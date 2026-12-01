let currentTranslationId = null;
let translationStarted = false;
let currentTheme = 'sepia';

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
  document.documentElement.dataset.theme = currentTheme;
  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.textContent = getThemeIcon(currentTheme);
    toggle.title = 'Theme: ' + getThemeLabel(currentTheme);
  }
}

const themeToggle = document.getElementById('themeToggle');
if (themeToggle) {
  themeToggle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  themeToggle.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const newTheme = getNextTheme(currentTheme);
    applyTheme(newTheme);
    chrome.storage.local.set({ theme: newTheme });
  });
}

chrome.storage.local.get(['theme'], (data) => {
  applyTheme(data.theme);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue);
  }
});

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.session.get(['selectedText'], (data) => {
    if (!data.selectedText) {
      showError('Metin bulunamadı.');
      return;
    }

    currentTranslationId = Date.now() + Math.random();

    const message = {
      type: 'translate',
      text: data.selectedText,
      context: {
        title: 'PDF',
        hostname: '',
        paragraph: ''
      },
      translationId: currentTranslationId
    };

    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        if (!translationStarted) {
          showError('Hata: ' + chrome.runtime.lastError.message);
        }
      }
    });
  });
});

// Streaming yanıtı al
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translationChunk') {
    // Sadece aktif çeviri ID'si ile eşleşen chunk'ları işle
    if (message.translationId && currentTranslationId && message.translationId !== currentTranslationId) {
      return;
    }

    const content = document.getElementById('content');

    if (message.isFirst) {
      content.textContent = '';
      content.className = 'translation-content';
      translationStarted = false;
      hideFallbackNote();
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
});

// AI'sız çeviri notunu göster
function showFallbackNote() {
  const note = document.getElementById('fallbackNote');
  if (note) note.style.display = 'block';
}

function hideFallbackNote() {
  const note = document.getElementById('fallbackNote');
  if (note) note.style.display = 'none';
}

// Hata göster
function showError(message) {
  const content = document.getElementById('content');
  content.textContent = message;
  content.className = 'translation-content error';
}
