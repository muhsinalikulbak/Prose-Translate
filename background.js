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
      resolve(cache[cacheKey] || null);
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
    handleTranslation(message, sender.tab?.id);
    return true; // Async response
  }
});

// Eklenti yüklendiğinde context menu oluştur
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translateSelection',
    title: 'Çevir',
    contexts: ['selection']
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

  if (!apiKey) {
    sendError(tabId, 'API anahtarı bulunamadı', translationId);
    return;
  }

  const systemPrompt = getSystemPrompt(targetLanguage || 'Türkçe');
  const userMessage = `<context>Sayfa: ${context.title} (${context.hostname})\nParagraf: ${context.paragraph}</context>\n<text>${text}</text>`;

  // Önbelleğe bak
  const cacheKey = await getCacheKey(targetLanguage || 'Türkçe', text, context.paragraph || '');
  const cached = await getCachedTranslation(cacheKey);
  if (cached) {
    chrome.tabs.sendMessage(tabId, {
      type: 'translationChunk',
      chunk: cached.translation,
      isFirst: true,
      translationId: translationId
    });
    return;
  }

  // Ana modelle dene
  let result = await tryTranslation(apiKey, model || 'gemini-3.1-flash-lite', userMessage, tabId, translationId, systemPrompt, cacheKey);
  if (result.success) return;

  // 503 veya 429 hatası ise retry
  if (result.retryable) {
    // 1 sn bekle, tekrar dene
    await sleep(1000);
    result = await tryTranslation(apiKey, model || 'gemini-3.1-flash-lite', userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;

    // 2 sn bekle, tekrar dene
    await sleep(2000);
    result = await tryTranslation(apiKey, model || 'gemini-3.1-flash-lite', userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;

    // Yedek modelle dene
    if (backupModel) {
      result = await tryTranslation(apiKey, backupModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
      if (result.success) return;
    }
  }

  // NVIDIA NIM API'ye geç
  if (nvidiaApiKey && nvidiaModel) {
    result = await tryNvidiaTranslation(nvidiaApiKey, nvidiaModel, userMessage, tabId, translationId, systemPrompt, cacheKey);
    if (result.success) return;
  }

  // Hepsi başarısız
  sendError(tabId, 'Servis şu an yoğun, biraz sonra tekrar dene', translationId);
}

// Tekil çeviri denemesi
async function tryTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey) {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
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
      if (response.status === 503 || response.status === 429) {
        return { success: false, retryable: true };
      }
      throw new Error(`API hatası: ${response.status} - ${errorText}`);
    }

    // Streaming yanıtı işle
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let isFirstChunk = true;
    let chunkReceived = false;
    let buffer = '';
    let fullTranslation = '';
    
    // 30 saniye timeout
    const timeout = setTimeout(() => {
      if (!chunkReceived) {
        sendError(tabId, 'Yanıt gelmedi, tekrar dene', translationId);
      }
    }, 30000);

    while (true) {
      const { done, value } = await reader.read();
      
      if (done) break;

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
                chrome.tabs.sendMessage(tabId, {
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
    
    clearTimeout(timeout);
    
    // Başarılı çeviriyi önbelleğe kaydet
    if (fullTranslation) {
      await saveCachedTranslation(cacheKey, fullTranslation);
    }
    
    return { success: true, retryable: false };

  } catch (error) {
    // Streaming başladıktan sonra gelen hatalarda tekrar deneme
    return { success: false, retryable: false };
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// NVIDIA NIM API çeviri denemesi
async function tryNvidiaTranslation(apiKey, model, userMessage, tabId, translationId, systemPrompt, cacheKey) {
  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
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
      throw new Error(`NVIDIA API hatası: ${response.status} - ${errorText}`);
    }

    // Streaming yanıtı işle
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let isFirstChunk = true;
    let chunkReceived = false;
    let buffer = '';
    let fullTranslation = '';
    
    // 30 saniye timeout
    const timeout = setTimeout(() => {
      if (!chunkReceived) {
        sendError(tabId, 'Yanıt gelmedi, tekrar dene', translationId);
      }
    }, 30000);

    while (true) {
      const { done, value } = await reader.read();
      
      if (done) break;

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
              chrome.tabs.sendMessage(tabId, {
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
    
    clearTimeout(timeout);
    
    // Başarılı çeviriyi önbelleğe kaydet
    if (fullTranslation) {
      await saveCachedTranslation(cacheKey, fullTranslation);
    }
    
    return { success: true, retryable: false };

  } catch (error) {
    // Streaming başladıktan sonra gelen hatalarda tekrar deneme
    return { success: false, retryable: false };
  }
}

// Hata mesajı gönder
function sendError(tabId, errorMessage, translationId) {
  chrome.tabs.sendMessage(tabId, {
    type: 'translationChunk',
    error: errorMessage,
    translationId: translationId
  });
}
