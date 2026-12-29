if (typeof importScripts === 'function') {
  importScripts('/src/shared/config.js', '/src/shared/languages.js');
}

// System prompt function
function getSystemPrompt(targetLanguage, sourceLanguage) {
  const sourceNote = sourceLanguage && sourceLanguage !== DEFAULT_SOURCE_LANGUAGE
    ? ` The text is written in ${sourceLanguage}.`
    : '';
  return `You are a translation engine. The user message contains <context> and <text> sections.
<context> is only for resolving meaning, tone, and terminology; NEVER translate, summarize,
or repeat it in the response. Translate ONLY what is inside <text> into ${targetLanguage}.${sourceNote}
Translate naturally and fluently, focusing on meaning rather than word-for-word. Keep technical terms
in their original form if necessary. If it is a single word or short phrase, give a short equivalent
that fits the context. Return only the translation, without explanations.
The text may have been copied from a PDF; fix broken line breaks and hyphenated words while translating.`;
}

// Create SHA-256 hash
async function getCacheKey(targetLanguage, text, paragraph, sourceLanguage) {
  let data = targetLanguage + "|" + text + "|" + paragraph;
  if (sourceLanguage && sourceLanguage !== DEFAULT_SOURCE_LANGUAGE) {
    data = sourceLanguage + "|" + data;
  }
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

// Get cached translation
async function getCachedTranslation(cacheKey) {
  return new Promise((resolve) => {
    chrome.storage.local.get(['translationCache'], (data) => {
      const cache = data.translationCache || {};
      const cached = cache[cacheKey] || null;
      // Fallback translations are not treated as cached
      if (cached && (cached.fallback === true || cached.isFallback === true)) {
        resolve(null);
        return;
      }
      resolve(cached);
    });
  });
}

// Save cached translation
async function saveCachedTranslation(cacheKey, translation) {
  return new Promise((resolve) => {
    chrome.storage.local.get(['translationCache'], (data) => {
      let cache = data.translationCache || {};
      const entries = Object.entries(cache);
      
      // If there are more than 300 entries, remove the oldest one (LRU)
      if (entries.length >= 300) {
        const sortedEntries = entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        delete cache[sortedEntries[0][0]];
      }
      
      cache[cacheKey] = {
        translation: translation,
        timestamp: Date.now()
      };
      
      chrome.storage.local.set({ translationCache: cache }, () => {
        resolve();
      });
    });
  });
}

// Listen for messages from the content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translate') {
    // Close the channel immediately; start async work in the background.
    sendResponse({ ok: true });
    const senderUrl = sender.url || '';
    const fromExtensionPage = senderUrl.startsWith(chrome.runtime.getURL(''));
    const tabId = fromExtensionPage ? undefined : sender.tab?.id;
    handleTranslation(message, tabId).catch((err) => {
      console.error('[translate] handleTranslation error', err);
    });
    return false;
  }
  if (message.type === 'openOptions') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }
});

// Create the context menu when the extension is installed
chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'translateSelection',
      title: 'Translate',
      contexts: ['selection']
    });
  });
  if (details.reason === 'install') {
    chrome.runtime.openOptionsPage();
  }
});

// Open settings from the toolbar button
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

// Context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translateSelection') {
    chrome.storage.session.set({ selectedText: info.selectionText }, () => {
      chrome.windows.create({
        type: 'popup',
        url: chrome.runtime.getURL('src/result/result.html'),
        width: 420,
        height: 320
      });
    });
  }
});

// Handle translation request
async function handleTranslation(message, tabId) {
  const { text, context, translationId } = message;

  // Read settings from storage
  const data = await new Promise((resolve) => {
    chrome.storage.local.get(['apiKey', 'model', 'backupModel', 'nvidiaApiKey', 'nvidiaModel', 'targetLanguage', 'sourceLanguage'], resolve);
  });

  const { apiKey, model, backupModel, nvidiaApiKey, nvidiaModel, targetLanguage, sourceLanguage } = data;
  const targetLang = getTargetLanguage(targetLanguage);
  const sourceLang = getSourceLanguage(sourceLanguage);
  const noApiKey = !apiKey && !nvidiaApiKey;

  const systemPrompt = getSystemPrompt(targetLang, sourceLang);
  const userMessage = `<context>Page: ${context.title} (${context.hostname})\nParagraph: ${context.paragraph}</context>\n<text>${text}</text>`;

  // Check the cache
  const cacheKey = await getCacheKey(targetLang, text, context.paragraph || '', sourceLang);
  const cached = await getCachedTranslation(cacheKey);
  if (cached && cached.fallback !== true && cached.isFallback !== true) {
    sendToTarget(tabId, {
      type: 'translationChunk',
      chunk: cached.translation,
      isFirst: true,
      translationId: translationId
    });
    return;
  }

  let lastError = null;

  // 1) Gemini primary model + existing retries
  if (apiKey) {
    const primaryModel = model || DEFAULT_MODEL;
    const backup = backupModel || DEFAULT_BACKUP_MODEL;
    // Send parallel requests on the first attempt; the first response wins
    let result = await tryHedgedTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey, HEDGE_COPIES);
    if (result.success) return;
    if (result.streamed) { markInterrupted(tabId, translationId); return; }
    lastError = result.lastError || lastError;

    if (result.retryable) {
      // Wait 1s and retry
      await sleep(1000);
      result = await tryTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;

      // Wait 2s and retry
      await sleep(2000);
      result = await tryTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;
    }

    // 2) Backup model
    if (backup && backup !== primaryModel) {
      result = await tryTranslation(apiKey, backup, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;
    }
  }

  // 3) NVIDIA NIM API (if key is available)
  if (nvidiaApiKey) {
    const nvidiaModelName = nvidiaModel || DEFAULT_NVIDIA_MODEL;
    const result = await tryNvidiaTranslation(nvidiaApiKey, nvidiaModelName, userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;
    if (result.streamed) { markInterrupted(tabId, translationId); return; }
    lastError = result.lastError || lastError;
  }

  // 4) Non-AI fallback translation
  const basic = await tryBasicTranslation(text, targetLang, sourceLang, tabId, translationId, noApiKey);
  if (basic.success) return;

  // Send the error if no translation was shown
  sendFinalError(tabId, translationId, lastError);
}

// Parallel request race: the first to send a chunk wins, others are cancelled
function createRace() {
  return { winner: null, controllers: new Map() };
}

function claimRace(race, attemptId) {
  if (race.winner === null) {
    race.winner = attemptId;
    for (const [id, controller] of race.controllers) {
      if (id !== attemptId && !controller.signal.aborted) {
        controller.abort();
      }
    }
    return true;
  }
  return race.winner === attemptId;
}

function isRaceLost(race, attemptId) {
  return race.winner !== null && race.winner !== attemptId;
}

async function tryHedgedTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey, copies) {
  const race = createRace();
  const attempts = [];
  for (let i = 0; i < copies; i++) {
    attempts.push(
      tryTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey, race, i)
    );
  }
  const results = await Promise.all(attempts);

  const streamedSuccess = results.find((r) => r && r.success && r.streamed);
  if (streamedSuccess) return streamedSuccess;

  const success = results.find((r) => r && r.success);
  if (success) return success;

  const streamedFail = results.find((r) => r && r.streamed);
  if (streamedFail) return streamedFail;

  const retryable = results.some((r) => r && r.retryable);
  const lastError = (results.find((r) => r && r.lastError) || {}).lastError || null;
  return { success: false, retryable, streamed: false, lastError };
}

// Single translation attempt
async function tryTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey, race, attemptId) {
  const controller = new AbortController();
  let timedOut = false;
  let isFirstChunk = true;
  let chunkReceived = false;
  let buffer = '';
  let fullTranslation = '';

  if (race) {
    race.controllers.set(attemptId, controller);
  }

  // Cancel the request if no response/data arrives for 30 seconds
  let timeout;
  const resetTimeout = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);
  };
  resetTimeout();

  try {
    const buildRequestBody = (includeThinkingConfig) => {
      const generationConfig = { maxOutputTokens: 4096 };
      if (includeThinkingConfig) {
        generationConfig.thinkingConfig = model.toLowerCase().includes('flash-lite')
          ? { thinkingLevel: 'minimal' }
          : { thinkingBudget: 0 };
      }
      return JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: userMessage
              }
            ]
          }
        ],
        systemInstruction: {
          parts: [
            {
              text: systemPrompt
            }
          ]
        },
        generationConfig
      });
    };

    const sendRequest = (includeThinkingConfig) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: buildRequestBody(includeThinkingConfig)
    });

    let response = await sendRequest(true);
    if (response.status === 400) {
      await response.text().catch(() => {});
      resetTimeout();
      response = await sendRequest(false);
    }

    if (!response.ok) {
      const errorText = await response.text();
      const status = response.status;
      return {
        success: false,
        retryable: status === 503 || status === 429,
        streamed: false,
        lastError: { status, message: errorText }
      };
    }

    // Process streaming response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      resetTimeout();

      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;
      const lines = buffer.split('\n');

      // The last line may be incomplete; keep it in the buffer
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);

          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);

            if (parsed.candidates?.[0]?.content?.parts) {
              // Combine text fields from all parts, skipping empty text
              let combinedText = '';
              for (const part of parsed.candidates[0].content.parts) {
                if (part.text && part.text.trim() !== '' && !part.thought) {
                  combinedText += part.text;
                }
              }

              if (combinedText) {
                if (race && !claimRace(race, attemptId)) {
                  controller.abort();
                  return { success: false, retryable: false, streamed: false, aborted: true, lastError: null };
                }
                chunkReceived = true;
                fullTranslation += combinedText;
                sendToTarget(tabId, {
                  type: 'translationChunk',
                  chunk: combinedText,
                  isFirst: isFirstChunk,
                  translationId: translationId
                });
                isFirstChunk = false;
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }
    }

    // Save successful translation to cache
    if (fullTranslation) {
      await saveCachedTranslation(cacheKey, fullTranslation);
    }

    return { success: true, retryable: false, streamed: chunkReceived, lastError: null };

  } catch (error) {
    if (race && isRaceLost(race, attemptId)) {
      return { success: false, retryable: false, streamed: false, aborted: true, lastError: null };
    }
    if (timedOut) {
      return { success: false, retryable: true, streamed: chunkReceived, lastError: { status: 0, message: 'timeout' } };
    }
    return { success: false, retryable: false, streamed: chunkReceived, lastError: { status: 0, message: error.message } };
  } finally {
    clearTimeout(timeout);
    if (race) {
      race.controllers.delete(attemptId);
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// NVIDIA NIM API translation attempt
async function tryNvidiaTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey) {
  const controller = new AbortController();
  let timedOut = false;
  let isFirstChunk = true;
  let chunkReceived = false;
  let buffer = '';
  let fullTranslation = '';

  // Cancel the request if no response/data arrives for 30 seconds
  let timeout;
  const resetTimeout = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);
  };
  resetTimeout();

  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: model,
        messages: [
          {
            role: 'system',
            content: systemPrompt
          },
          {
            role: 'user',
            content: userMessage
          }
        ],
        stream: true,
        max_tokens: 4096
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      const status = response.status;
      return {
        success: false,
        retryable: status === 503 || status === 429,
        streamed: false,
        lastError: { status, message: errorText }
      };
    }

    // Process streaming response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      resetTimeout();

      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;
      const lines = buffer.split('\n');

      // The last line may be incomplete; keep it in the buffer
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);

          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);

            if (parsed.choices?.[0]?.delta?.content) {
              chunkReceived = true;
              fullTranslation += parsed.choices[0].delta.content;
              sendToTarget(tabId, {
                type: 'translationChunk',
                chunk: parsed.choices[0].delta.content,
                isFirst: isFirstChunk,
                translationId: translationId
              });
              isFirstChunk = false;
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }
    }

    // Save successful translation to cache
    if (fullTranslation) {
      await saveCachedTranslation(cacheKey, fullTranslation);
    }

    return { success: true, retryable: false, streamed: chunkReceived, lastError: null };

  } catch (error) {
    if (timedOut) {
      return { success: false, retryable: true, streamed: chunkReceived, lastError: { status: 0, message: 'timeout' } };
    }
    return { success: false, retryable: false, streamed: chunkReceived, lastError: { status: 0, message: error.message } };
  } finally {
    clearTimeout(timeout);
  }
}

// Send the message to the content script or extension page
function sendToTarget(tabId, message) {
  if (tabId !== undefined && tabId !== null) {
    chrome.tabs.sendMessage(tabId, message, () => { void chrome.runtime.lastError; });
  } else {
    chrome.runtime.sendMessage(message, () => { void chrome.runtime.lastError; });
  }
}

// Keep existing text and append an interrupted marker if the stream cuts off
function markInterrupted(tabId, translationId) {
  sendToTarget(tabId, {
    type: 'translationChunk',
    chunk: ' …[interrupted]',
    isFirst: false,
    translationId: translationId
  });
}

// Split long text into chunks at sentence or line boundaries
function splitText(text, maxLength) {
  if (text.length <= maxLength) return [text];

  const chunks = [];
  let remaining = text;

  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength);
    let cut = window.lastIndexOf('\n');

    if (cut < maxLength * 0.5) {
      cut = -1;
      for (let i = window.length - 1; i > 0; i--) {
        const ch = window[i];
        if ((ch === '.' || ch === '!' || ch === '?' || ch === '。' || ch === '！' || ch === '？')
          && (i + 1 >= window.length || /\s/.test(window[i + 1]))) {
          cut = i;
          break;
        }
      }
    }

    if (cut <= 0) cut = window.lastIndexOf(' ');
    if (cut <= 0) cut = maxLength - 1;

    chunks.push(remaining.slice(0, cut + 1));
    remaining = remaining.slice(cut + 1);
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

// Non-AI fallback translation (Google Translate)
async function tryBasicTranslation(text, targetLanguage, sourceLanguage, tabId, translationId, noApiKey) {
  const target = findLanguage(targetLanguage);
  if (!target) return { success: false };

  const source = sourceLanguage && sourceLanguage !== DEFAULT_SOURCE_LANGUAGE
    ? findLanguage(sourceLanguage)
    : null;
  const sourceCode = source ? source.code : 'auto';

  try {
    const parts = splitText(text, 1500);
    let translated = '';

    for (const part of parts) {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceCode)}&tl=${encodeURIComponent(target.code)}&dt=t&q=${encodeURIComponent(part)}`;
      const response = await fetch(url);
      if (!response.ok) return { success: false };

      const json = await response.json();
      const segments = json?.[0] || [];
      for (const segment of segments) {
        translated += segment?.[0] || '';
      }
    }

    sendToTarget(tabId, {
      type: 'translationChunk',
      chunk: translated,
      isFirst: true,
      fallback: true,
      noApiKey: noApiKey,
      translationId: translationId
    });

    return { success: true };
  } catch (error) {
    return { success: false };
  }
}

// Shorten the error message to make it readable
function shortErrorMessage(lastError) {
  if (!lastError || !lastError.message) return null;
  let message = lastError.message;

  try {
    const parsed = JSON.parse(message);
    message = parsed?.error?.message || message;
  } catch (e) {
    // Not JSON; use as-is
  }

  message = message.replace(/\s+/g, ' ').trim();
  if (message.length > 200) message = message.slice(0, 200) + '…';
  return message || null;
}

// Send the final error message
function sendFinalError(tabId, translationId, lastError) {
  const status = lastError && lastError.status;
  let message;

  if (!lastError) {
    message = 'No API key found';
  } else if (status === 503 || status === 429) {
    message = 'Service is busy, please try again shortly';
  } else if (status >= 400 && status < 500) {
    message = shortErrorMessage(lastError) || `API error: ${status}`;
  } else {
    message = 'Service is busy, please try again shortly';
  }

  sendError(tabId, message, translationId);
}

// Send error message
function sendError(tabId, errorMessage, translationId) {
  sendToTarget(tabId, {
    type: 'translationChunk',
    error: errorMessage,
    translationId: translationId
  });
}
