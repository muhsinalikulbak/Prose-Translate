let translateButton = null;
let translationBox = null;
let shadowHost = null;
let shadowRoot = null;
let selectedText = '';
let currentTranslationId = null;

// Seçimin geçtiği en yakın blok elementinin metnini al
function getBlockElementText(selection) {
  const range = selection.getRangeAt(0);
  let element = range.commonAncestorContainer;
  
  // Text node ise parent'a git
  if (element.nodeType === Node.TEXT_NODE) {
    element = element.parentElement;
  }
  
  // En yakın blok elementi bul
  const blockElement = element.closest('p, li, blockquote, div');
  if (!blockElement) {
    return '';
  }
  
  let text = blockElement.innerText || '';
  
  // Seçimin etrafından kes, en fazla 600 karakter
  const selectionText = selection.toString();
  const selectionIndex = text.indexOf(selectionText);
  
  if (selectionIndex !== -1) {
    const start = Math.max(0, selectionIndex - 150);
    const end = Math.min(text.length, selectionIndex + selectionText.length + 150);
    text = text.substring(start, end);
  } else {
    text = text.substring(0, 600);
  }
  
  return text;
}

// Sayfa bağlamını çeviri anında al
function getPageContext(selection) {
  return {
    title: document.title,
    hostname: window.location.hostname,
    paragraph: getBlockElementText(selection)
  };
}

// Seçim butonunu oluştur
function createTranslateButton(selection) {
  if (translateButton) {
    translateButton.remove();
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  const button = document.createElement('div');
  button.className = 'prose-translate-button';
  button.textContent = 'Çevir';
  button.style.cssText = `
    position: fixed;
    left: ${rect.right + 5}px;
    top: ${rect.top}px;
    background: #2563eb;
    color: white;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    cursor: pointer;
    z-index: 2147483647;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    user-select: none;
  `;

  button.addEventListener('mousedown', (e) => {
    console.log('[translate] button mousedown');
    e.preventDefault();
    e.stopPropagation();
    const selection = window.getSelection();
    openTranslationBox(selectedText, selection);
  });

  document.body.appendChild(button);
  translateButton = button;
}

// Seçimi dinle
document.addEventListener('mouseup', (e) => {
  const selection = window.getSelection();
  const text = selection.toString().trim();

  // Eğer olay butonun kendisinden geldiyse butonu gizleme
  if (translateButton && e.composedPath().includes(translateButton)) {
    return;
  }

  if (text.length > 0) {
    selectedText = text;
    createTranslateButton(selection);
  } else {
    if (translateButton) {
      translateButton.remove();
      translateButton = null;
    }
  }
});

// Çeviri kutusunu aç
function openTranslationBox(text, selection) {
  if (translationBox) {
    closeTranslationBox();
  }

  // Yeni çeviri ID'si oluştur
  currentTranslationId = Date.now() + Math.random();

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  // Shadow DOM host oluştur
  shadowHost = document.createElement('div');
  shadowHost.style.cssText = `
    position: fixed;
    left: ${rect.right + 5}px;
    top: ${rect.top + 30}px;
    z-index: 2147483647;
  `;

  // Shadow root oluştur
  shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  // Shadow DOM içindeki stil ve içerik
  const style = document.createElement('style');
  style.textContent = `
    .translation-box {
      background: white;
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.15);
      max-width: 400px;
      max-height: 300px;
      overflow-y: auto;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: #1a1a1a;
    }
    .translation-header {
      padding: 12px 16px;
      border-bottom: 1px solid #e5e5e5;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f8f9fa;
      border-radius: 8px 8px 0 0;
    }
    .translation-title {
      font-weight: 600;
      color: #1a1a1a;
      margin: 0;
      font-size: 14px;
    }
    .close-button {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: #666;
      padding: 0;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
    }
    .close-button:hover {
      background: #e5e5e5;
      color: #1a1a1a;
    }
    .translation-content {
      padding: 16px;
      white-space: pre-wrap;
      word-wrap: break-word;
    }
    .loading {
      color: #666;
      font-style: italic;
    }
    .error {
      color: #dc2626;
      background: #fef2f2;
      padding: 12px;
      border-radius: 4px;
      border: 1px solid #fecaca;
    }
  `;

  const box = document.createElement('div');
  box.className = 'translation-box';
  box.innerHTML = `
    <div class="translation-header">
      <span class="translation-title">Çeviri</span>
      <button class="close-button">×</button>
    </div>
    <div class="translation-content">
      <span class="loading">Çevriliyor...</span>
    </div>
  `;

  // Kapatma butonu
  const closeButton = box.querySelector('.close-button');
  closeButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeTranslationBox();
  });

  shadowRoot.appendChild(style);
  shadowRoot.appendChild(box);
  document.body.appendChild(shadowHost);
  translationBox = box;

  // Çeviri isteği gönder
  requestTranslation(text, selection);
}

// Çeviri kutusunu kapat
function closeTranslationBox() {
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
    shadowRoot = null;
    translationBox = null;
    currentTranslationId = null;
  }
}

// Kutu dışına tıklayınca kapat ve butonu gizle
document.addEventListener('mousedown', (e) => {
  if (shadowHost && !shadowHost.contains(e.target)) {
    closeTranslationBox();
  }
  if (translateButton && !translateButton.contains(e.target)) {
    translateButton.remove();
    translateButton = null;
  }
});

// Esc ile kapat
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && translationBox) {
    closeTranslationBox();
  }
});

// Çeviri isteği
function requestTranslation(text, selection) {
  if (!chrome.runtime?.id) {
    showError('Extension yenilendi, sayfayı yenile');
    return;
  }

  // Metni en fazla 5000 karakter ile sınırla
  const limitedText = text.length > 5000 ? text.substring(0, 5000) : text;

  // Bağlamı çeviri anında hesapla
  const context = getPageContext(selection);

  chrome.storage.local.get(['targetLanguage'], (data) => {

    const message = {
      type: 'translate',
      text: limitedText,
      context: context,
      translationId: currentTranslationId
    };

    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        console.log('[translate] runtime error:', chrome.runtime.lastError);
        showError('Hata: ' + chrome.runtime.lastError.message);
      }
    });
  });
}

// Hata göster
function showError(message) {
  if (translationBox) {
    const content = translationBox.querySelector('.translation-content');
    content.innerHTML = `<div class="error">${message}</div>`;
  }
}

// Streaming yanıtı al
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translationChunk') {
    // Sadece aktif çeviri ID'si ile eşleşen chunk'ları işle (eğer ID varsa)
    if (message.translationId && currentTranslationId && message.translationId !== currentTranslationId) {
      console.log('[translate] ignoring old chunk', message.translationId, currentTranslationId);
      return;
    }

    if (translationBox) {
      const content = translationBox.querySelector('.translation-content');
      
      if (message.isFirst) {
        content.textContent = '';
      }
      
      if (message.error) {
        showError(message.error);
      } else {
        content.textContent += message.chunk;
      }
    }
  }
});
