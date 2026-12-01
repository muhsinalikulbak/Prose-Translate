let translateButton = null;
let translationBox = null;
let shadowHost = null;
let shadowRoot = null;
let selectedText = '';
let currentTranslationId = null;

let lastMouseX = null;
let lastMouseY = null;
let isDragging = false;
let suppressNextMouseup = false;
let boxMovedByUser = false;
let translationStarted = false;
let boxAnchor = { x: 0, y: 0 };
let boxResizeObserver = null;
let currentTheme = 'sepia';
let themeToggleButton = null;

function getPreferredTheme(theme) {
  if (theme === 'sepia' || theme === 'slate' || theme === 'dark') return theme;
  if (theme === 'light') return 'sepia';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'sepia';
}

function getThemeIcon(theme) {
  if (theme === 'slate') return '◑';
  if (theme === 'dark') return '🌙';
  return '📜';
}

function getThemeLabel(theme) {
  if (theme === 'slate') return 'Slate';
  if (theme === 'dark') return 'Dark';
  return 'Sepia';
}

function getNextTheme(theme) {
  if (theme === 'sepia') return 'slate';
  if (theme === 'slate') return 'dark';
  return 'sepia';
}

function applyTheme(theme) {
  currentTheme = getPreferredTheme(theme);
  if (translationBox) {
    translationBox.dataset.theme = currentTheme;
  }
  if (themeToggleButton) {
    themeToggleButton.textContent = getThemeIcon(currentTheme);
    themeToggleButton.title = 'Theme: ' + getThemeLabel(currentTheme);
  }
}

chrome.storage.local.get(['theme'], (data) => {
  applyTheme(data.theme);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue);
  }
});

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

// Ekrandaki konumu viewport içinde tut
function clampToViewport(element, left, top, margin = 8) {
  const rect = element.getBoundingClientRect();
  const maxLeft = window.innerWidth - rect.width - margin;
  const maxTop = window.innerHeight - rect.height - margin;
  return {
    left: Math.max(margin, Math.min(left, maxLeft)),
    top: Math.max(margin, Math.min(top, maxTop))
  };
}

// Seçimin yakınındaki noktayı bul
function getAnchorPoint(selection) {
  if (lastMouseX !== null && lastMouseY !== null) {
    return { x: lastMouseX, y: lastMouseY };
  }

  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
  return { x: rect.right, y: rect.bottom };
}

// Seçim butonunu oluştur
function createTranslateButton(selection) {
  if (translateButton) {
    translateButton.remove();
  }

  const anchor = getAnchorPoint(selection);

  const button = document.createElement('div');
  button.className = 'prose-translate-button';
  button.textContent = 'Translate';
  button.style.cssText = `
    position: fixed;
    left: 0px;
    top: 0px;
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
    e.preventDefault();
    e.stopPropagation();
    const selection = window.getSelection();
    openTranslationBox(selectedText, selection);
  });

  document.body.appendChild(button);
  const position = clampToViewport(button, anchor.x + 5, anchor.y + 5);
  button.style.left = position.left + 'px';
  button.style.top = position.top + 'px';
  translateButton = button;
}

// Seçimi dinle
document.addEventListener('mouseup', (e) => {
  // × ile kapatma sonrası butonun tekrar çıkmasını engelle
  if (suppressNextMouseup) {
    suppressNextMouseup = false;
    return;
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  // Sürükleme bitişi ya da kutu içindeki mouseup butonu tekrar göstermesin
  if (isDragging) return;
  const path = e.composedPath ? e.composedPath() : [];
  if (shadowHost && (path.includes(shadowHost) || shadowHost.contains(e.target))) return;

  const selection = window.getSelection();
  const text = selection.toString().trim();

  // Eğer olay butonun kendisinden geldiyse butonu gizleme
  if (translateButton && path.includes(translateButton)) {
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

// Kutuyu viewport içinde konumlandır
function positionBox(useAnchor) {
  if (!shadowHost || !translationBox) return;
  const margin = 8;
  const rect = translationBox.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;

  let left = parseFloat(shadowHost.style.left) || 0;
  let top = parseFloat(shadowHost.style.top) || 0;

  if (useAnchor && !boxMovedByUser) {
    left = boxAnchor.x + 5;
    top = boxAnchor.y + 10;

    // Sağa taşıyorsa kaydır
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - margin - width;
    }

    // Altta yer yoksa noktanın üstüne koy
    if (top + height > window.innerHeight - margin) {
      top = boxAnchor.y - height - 10;
    }
  }

  left = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
  top = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

  shadowHost.style.left = left + 'px';
  shadowHost.style.top = top + 'px';
}

// Başlıktan sürüklemeyi başlat
function startDrag(e) {
  if (!shadowHost || !translationBox) return;

  isDragging = true;
  const startX = e.clientX;
  const startY = e.clientY;
  const startLeft = parseFloat(shadowHost.style.left) || 0;
  const startTop = parseFloat(shadowHost.style.top) || 0;
  const previousUserSelect = document.body.style.userSelect;
  document.body.style.userSelect = 'none';

  const onMove = (ev) => {
    const left = startLeft + (ev.clientX - startX);
    const top = startTop + (ev.clientY - startY);
    const position = clampToViewport(shadowHost, left, top);
    shadowHost.style.left = position.left + 'px';
    shadowHost.style.top = position.top + 'px';
    boxMovedByUser = true;
  };

  const onUp = () => {
    isDragging = false;
    document.body.style.userSelect = previousUserSelect;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  };

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

// Çeviri kutusunu aç
function openTranslationBox(text, selection) {
  if (translationBox) {
    closeTranslationBox();
  }

  // Yeni çeviri ID'si oluştur
  currentTranslationId = Date.now() + Math.random();
  translationStarted = false;
  boxMovedByUser = false;
  isDragging = false;

  const anchor = getAnchorPoint(selection);
  boxAnchor = anchor;

  // Shadow DOM host oluştur
  shadowHost = document.createElement('div');
  shadowHost.style.cssText = `
    position: fixed;
    left: ${anchor.x + 5}px;
    top: ${anchor.y + 10}px;
    z-index: 2147483647;
  `;

  // Shadow root oluştur
  shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  // Shadow DOM içindeki stil ve içerik
  const style = document.createElement('style');
  style.textContent = `
    .translation-box {
      --bg: #f4ecd8;
      --text: #3b3226;
      --header-bg: #ebe0c9;
      --border: #d8cbb0;
      --muted: #7a6d5a;
      --error-bg: #f5dedb;
      --error-text: #a62b2b;
      --error-border: #dfa8a2;
      background: var(--bg);
      color: var(--text);
      border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.15);
      max-width: min(400px, calc(100vw - 16px));
      max-height: min(300px, 60vh);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    .translation-box[data-theme="sepia"] {
      --bg: #f4ecd8;
      --text: #3b3226;
      --header-bg: #ebe0c9;
      --border: #d8cbb0;
      --muted: #7a6d5a;
      --error-bg: #f5dedb;
      --error-text: #a62b2b;
      --error-border: #dfa8a2;
    }
    .translation-box[data-theme="slate"] {
      --bg: #2b303b;
      --text: #d8dee9;
      --header-bg: #343a46;
      --border: #434c5e;
      --muted: #9aa5b8;
      --error-bg: #45292e;
      --error-text: #f28b82;
      --error-border: #7a3e46;
    }
    .translation-box[data-theme="dark"] {
      --bg: #18181b;
      --text: #e4e4e7;
      --header-bg: #222226;
      --border: #333338;
      --muted: #9ca3af;
      --error-bg: #3a1f1f;
      --error-text: #f87171;
      --error-border: #7f1d1d;
    }
    .translation-header {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--header-bg);
      border-radius: 8px 8px 0 0;
      cursor: grab;
      user-select: none;
    }
    .translation-header:active {
      cursor: grabbing;
    }
    .translation-title {
      font-weight: 600;
      color: var(--text);
      margin: 0;
      font-size: 14px;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .close-button,
    .theme-toggle {
      background: none;
      border: none;
      font-size: 20px;
      cursor: pointer;
      color: var(--muted);
      padding: 0;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 4px;
    }
    .theme-toggle {
      font-size: 16px;
    }
    .close-button:hover,
    .theme-toggle:hover {
      background: var(--border);
      color: var(--text);
    }
    .translation-content {
      padding: 16px;
      white-space: pre-wrap;
      word-wrap: break-word;
      overflow-y: auto;
      flex: 1 1 auto;
      min-height: 0;
      color: var(--text);
    }
    .loading {
      color: var(--muted);
      font-style: italic;
    }
    .error {
      color: var(--error-text);
      background: var(--error-bg);
      padding: 12px;
      border-radius: 4px;
      border: 1px solid var(--error-border);
    }
    .fallback-note {
      font-size: 11px;
      color: var(--muted);
      padding: 0 16px 12px;
    }
  `;

  const box = document.createElement('div');
  box.className = 'translation-box';
  box.dataset.theme = currentTheme;
  box.innerHTML = `
    <div class="translation-header">
      <span class="translation-title">Translate</span>
      <div class="header-actions">
        <button class="theme-toggle" title="Theme: Sepia">📜</button>
        <button class="close-button">×</button>
      </div>
    </div>
    <div class="translation-content">
      <span class="loading">Translating...</span>
    </div>
  `;

  // Sürükleme (tema ve × butonları hariç)
  const header = box.querySelector('.translation-header');
  header.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.close-button, .theme-toggle')) return;
    e.preventDefault();
    e.stopPropagation();
    startDrag(e);
  });

  // Tema geçiş butonu
  themeToggleButton = box.querySelector('.theme-toggle');
  themeToggleButton.textContent = getThemeIcon(currentTheme);
  themeToggleButton.title = 'Theme: ' + getThemeLabel(currentTheme);
  themeToggleButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  themeToggleButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  themeToggleButton.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const newTheme = getNextTheme(currentTheme);
    applyTheme(newTheme);
    chrome.storage.local.set({ theme: newTheme });
  });

  // Kapatma butonu
  const closeButton = box.querySelector('.close-button');
  closeButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    suppressNextMouseup = true;
    closeTranslationBox();
  });
  closeButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
    suppressNextMouseup = false;
  });

  shadowRoot.appendChild(style);
  shadowRoot.appendChild(box);
  document.body.appendChild(shadowHost);
  translationBox = box;

  // Tema ayarını tazele
  chrome.storage.local.get(['theme'], (data) => {
    applyTheme(data.theme);
  });

  // Boyut değiştikçe viewport içinde tut
  boxResizeObserver = new ResizeObserver(() => {
    positionBox(true);
  });
  boxResizeObserver.observe(translationBox);

  positionBox(true);

  // Çeviri isteği gönder
  requestTranslation(text, selection);
}

// Çeviri kutusunu kapat
function closeTranslationBox() {
  if (boxResizeObserver) {
    boxResizeObserver.disconnect();
    boxResizeObserver = null;
  }
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
    shadowRoot = null;
    translationBox = null;
    themeToggleButton = null;
    currentTranslationId = null;
    translationStarted = false;
  }
}

// Kutu dışına tıklayınca kapat ve butonu gizle
document.addEventListener('mousedown', (e) => {
  const path = e.composedPath ? e.composedPath() : [];
  if (shadowHost && !path.includes(shadowHost) && !shadowHost.contains(e.target)) {
    closeTranslationBox();
  }
  if (translateButton && !path.includes(translateButton) && !translateButton.contains(e.target)) {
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

    const requestId = currentTranslationId;
    const message = {
      type: 'translate',
      text: limitedText,
      context: context,
      translationId: requestId
    };

    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        console.log('[translate] runtime error:', chrome.runtime.lastError);
        if (currentTranslationId === requestId && !translationStarted) {
          showError('Hata: ' + chrome.runtime.lastError.message);
        }
      }
    });
  });
}

// Hata göster
function showError(message) {
  if (translationBox) {
    const content = translationBox.querySelector('.translation-content');
    content.textContent = '';
    const error = document.createElement('div');
    error.className = 'error';
    error.textContent = message;
    content.appendChild(error);
  }
}

// AI'sız çeviri notunu göster
function showFallbackNote() {
  if (!translationBox) return;
  if (translationBox.querySelector('.fallback-note')) return;
  const note = document.createElement('div');
  note.className = 'fallback-note';
  note.textContent = 'Basic translation (AI unavailable)';
  translationBox.appendChild(note);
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
        translationStarted = false;
        const existingNote = translationBox.querySelector('.fallback-note');
        if (existingNote) existingNote.remove();
      }

      if (message.error) {
        if (!translationStarted) {
          showError(message.error);
        }
        return;
      }

      if (message.chunk) {
        content.textContent += message.chunk;
        translationStarted = true;
      }

      if (message.fallback) {
        showFallbackNote();
      }
    }
  }
});
