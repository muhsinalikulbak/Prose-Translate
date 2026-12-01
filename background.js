// System prompt function
function getSystemPrompt(targetLanguage) {
  return `Sen bir çeviri motorusun. Kullanıcı mesajında <context> ve <text> bölümleri var.
<context> sadece anlamı, tonu ve terimleri çözmek için, ASLA çevirme, özetleme
ya da yanıtta tekrar etme. SADECE <text> içindekini ${targetLanguage} diline çevir.
Doğal ve akıcı çevir, kelimesi kelimesine değil anlam odaklı. Teknik terimleri
gerekiyorsa orijinal bırak. Tek kelime ya da kısa ifadeyse bağlama uygun kısa
karşılığını ver. Sadece çeviriyi döndür, açıklama ekleme.
Metin PDF'den kopyalanmış olabilir; bozuk satır sonlarını ve tire ile bölünmüş kelimeleri düzelterek çevir.`;
}

// SHA-256 hash oluştur
async function getCacheKey(targetLanguage, text, paragraph) {
  const data = targetLanguage + "|" + text + "|" + paragraph;
  const encoder = new TextEncoder();
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

// Önbellekten çeviri al
async function getCachedTranslation(cacheKey) {
  return new Promise((resolve) => {
    chrome.storage.local.get(['translationCache'], (data) => {
      const cache = data.translationCache || {};
      const cached = cache[cacheKey] || null;
      // Fallback çevirileri önbellekten sayılmaz
      if (cached && (cached.fallback === true || cached.isFallback === true)) {
        resolve(null);
        return;
      }
      resolve(cached);
    });
  });
}

// Önbelleğe çeviri kaydet
async function saveCachedTranslation(cacheKey, translation) {
  return new Promise((resolve) => {
    chrome.storage.local.get(['translationCache'], (data) => {
      let cache = data.translationCache || {};
      const entries = Object.entries(cache);
      
      // 300'den fazla ise en eskiyi sil (LRRU)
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

// Content script'ten mesaj dinle
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translate') {
    // Kanalı hemen kapat; async işi arka planda başlat.
    sendResponse({ ok: true });
    handleTranslation(message, sender.tab?.id).catch((err) => {
      console.error('[translate] handleTranslation error', err);
    });
    return false;
  }
});

// Eklenti yüklendiğinde context menu oluştur
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'translateSelection',
      title: 'Translate',
      contexts: ['selection']
    });
  });
});

// Context menu tıklama
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translateSelection') {
    chrome.storage.session.set({ selectedText: info.selectionText }, () => {
      chrome.windows.create({
        type: 'popup',
        url: 'result.html',
        width: 420,
        height: 320
      });
    });
  }
});

// Çeviri isteğini işle
async function handleTranslation(message, tabId) {
  const { text, context, translationId } = message;

  // Ayarları storage'dan oku
  const data = await new Promise((resolve) => {
    chrome.storage.local.get(['apiKey', 'model', 'backupModel', 'nvidiaApiKey', 'nvidiaModel', 'targetLanguage'], resolve);
  });

  const { apiKey, model, targetLanguage, backupModel, nvidiaApiKey, nvidiaModel } = data;
  const targetLang = targetLanguage || 'Türkçe';

  const systemPrompt = getSystemPrompt(targetLang);
  const userMessage = `<context>Sayfa: ${context.title} (${context.hostname})\nParagraf: ${context.paragraph}</context>\n<text>${text}</text>`;

  // Önbelleğe bak
  const cacheKey = await getCacheKey(targetLang, text, context.paragraph || '');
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

  // 1) Gemini ana model + mevcut tekrar denemeler
  if (apiKey) {
    const primaryModel = model || 'gemini-3.1-flash-lite';
    let result = await tryTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;
    if (result.streamed) { markInterrupted(tabId, translationId); return; }
    lastError = result.lastError || lastError;

    if (result.retryable) {
      // 1 sn bekle, tekrar dene
      await sleep(1000);
      result = await tryTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;

      // 2 sn bekle, tekrar dene
      await sleep(2000);
      result = await tryTranslation(apiKey, primaryModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;
    }

    // 2) Yedek model
    if (backupModel && backupModel !== primaryModel) {
      result = await tryTranslation(apiKey, backupModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
      if (result.streamed) { markInterrupted(tabId, translationId); return; }
      lastError = result.lastError || lastError;
    }
  }

  // 3) NVIDIA NIM API (anahtar varsa)
  if (nvidiaApiKey && nvidiaModel) {
    const result = await tryNvidiaTranslation(nvidiaApiKey, nvidiaModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;
    if (result.streamed) { markInterrupted(tabId, translationId); return; }
    lastError = result.lastError || lastError;
  }

  // 4) AI'sız yedek çeviri
  const basic = await tryBasicTranslation(text, targetLang, tabId, translationId);
  if (basic.success) return;

  // Hiçbir çeviri gösterilmediyse hatayı gönder
  sendFinalError(tabId, translationId, lastError);
}

// Tekil çeviri denemesi
async function tryTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey) {
  const controller = new AbortController();
  let timedOut = false;
  let isFirstChunk = true;
  let chunkReceived = false;
  let buffer = '';
  let fullTranslation = '';

  // 30 saniye boyunca yanıt/veri gelmezse isteği iptal et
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
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: JSON.stringify({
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
        generationConfig: {
          maxOutputTokens: 4096,
          thinkingConfig: {
            thinkingBudget: 0
          }
        }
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

    // Streaming yanıtı işle
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      resetTimeout();

      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;
      const lines = buffer.split('\n');

      // Son satır tamamlanmamış olabilir, buffer'da tut
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);

          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);

            if (parsed.candidates?.[0]?.content?.parts) {
              // Tüm parts içindeki text alanlarını birleştir, boş text olanları atla
              let combinedText = '';
              for (const part of parsed.candidates[0].content.parts) {
                if (part.text && part.text.trim() !== '' && !part.thought) {
                  combinedText += part.text;
                }
              }

              if (combinedText) {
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
            // Parse hatasını yoksay
          }
        }
      }
    }

    // Başarılı çeviriyi önbelleğe kaydet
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

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// NVIDIA NIM API çeviri denemesi
async function tryNvidiaTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey) {
  const controller = new AbortController();
  let timedOut = false;
  let isFirstChunk = true;
  let chunkReceived = false;
  let buffer = '';
  let fullTranslation = '';

  // 30 saniye boyunca yanıt/veri gelmezse isteği iptal et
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

    // Streaming yanıtı işle
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      resetTimeout();

      const chunk = decoder.decode(value, { stream: true });
      buffer += chunk;
      const lines = buffer.split('\n');

      // Son satır tamamlanmamış olabilir, buffer'da tut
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
            // Parse hatasını yoksay
          }
        }
      }
    }

    // Başarılı çeviriyi önbelleğe kaydet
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

// Mesajı content script'e ya da eklenti sayfasına gönder
function sendToTarget(tabId, message) {
  if (tabId !== undefined && tabId !== null) {
    chrome.tabs.sendMessage(tabId, message, () => { void chrome.runtime.lastError; });
  } else {
    chrome.runtime.sendMessage(message, () => { void chrome.runtime.lastError; });
  }
}

// Akış yarıda koptuğunda mevcut metni koruyup kesildi işareti ekle
function markInterrupted(tabId, translationId) {
  sendToTarget(tabId, {
    type: 'translationChunk',
    chunk: ' …[kesildi]',
    isFirst: false,
    translationId: translationId
  });
}

// Dil adı -> kod eşleme tablosu (anahtarlar aksan/büyük-küçük harf duyarsız)
const LANGUAGE_CODES = {
  'turkce': 'tr',
  'turkish': 'tr',
  'ingilizce': 'en',
  'english': 'en',
  'almanca': 'de',
  'german': 'de',
  'fransizca': 'fr',
  'french': 'fr',
  'ispanyolca': 'es',
  'spanish': 'es',
  'italyanca': 'it',
  'italian': 'it',
  'rusca': 'ru',
  'russian': 'ru',
  'arapca': 'ar',
  'arabic': 'ar',
  'japonca': 'ja',
  'japanese': 'ja',
  'korece': 'ko',
  'korean': 'ko',
  'cince': 'zh-CN',
  'chinese': 'zh-CN',
  'portekizce': 'pt',
  'portuguese': 'pt',
  'hollandaca': 'nl',
  'dutch': 'nl'
};

function getLanguageCode(name) {
  if (!name) return null;
  const key = name.toString().toLowerCase()
    .replace(/\u0131/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return LANGUAGE_CODES[key] || null;
}

// Uzun metni cümle ya da satır sonundan parçalara böl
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

// AI'sız yedek çeviri (Google Translate)
async function tryBasicTranslation(text, targetLanguage, tabId, translationId) {
  const code = getLanguageCode(targetLanguage);
  if (!code) return { success: false };

  try {
    const parts = splitText(text, 1500);
    let translated = '';

    for (const part of parts) {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(code)}&dt=t&q=${encodeURIComponent(part)}`;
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
      translationId: translationId
    });

    return { success: true };
  } catch (error) {
    return { success: false };
  }
}

// Hata metnini kısa ve okunur hale getir
function shortErrorMessage(lastError) {
  if (!lastError || !lastError.message) return null;
  let message = lastError.message;

  try {
    const parsed = JSON.parse(message);
    message = parsed?.error?.message || message;
  } catch (e) {
    // JSON değil, olduğu gibi kullan
  }

  message = message.replace(/\s+/g, ' ').trim();
  if (message.length > 200) message = message.slice(0, 200) + '…';
  return message || null;
}

// Nihai hata mesajını gönder
function sendFinalError(tabId, translationId, lastError) {
  const status = lastError && lastError.status;
  let message;

  if (!lastError) {
    message = 'API anahtarı bulunamadı';
  } else if (status === 503 || status === 429) {
    message = 'Servis şu an yoğun, biraz sonra tekrar dene';
  } else if (status >= 400 && status < 500) {
    message = shortErrorMessage(lastError) || `API hatası: ${status}`;
  } else {
    message = 'Servis şu an yoğun, biraz sonra tekrar dene';
  }

  sendError(tabId, message, translationId);
}

// Hata mesajı gönder
function sendError(tabId, errorMessage, translationId) {
  sendToTarget(tabId, {
    type: 'translationChunk',
    error: errorMessage,
    translationId: translationId
  });
}
