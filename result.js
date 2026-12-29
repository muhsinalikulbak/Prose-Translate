let currentTranslationId = null;
let translationStarted = false;
let currentTheme = 'dark';
let currentFont = 3;

const FONTS = [
  { id: 'sans', label: 'Sans', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
  { id: 'serif', label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Mono', stack: "'SFMono-Regular', Consolas, 'Courier New', monospace" },
  { id: 'rounded', label: 'Rounded', stack: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { id: 'comic', label: 'Comic', stack: "'Comic Sans MS', 'Chalkboard SE', cursive" }
];

function getPreferredTheme(theme) {
  if (theme === 'sepia' || theme === 'pink' || theme === 'slate' || theme === 'night' || theme === 'dark') return theme;
  if (theme === 'light') return 'sepia';
  return 'dark';
}

function getThemeIcon(theme) {
  if (theme === 'pink') return '🌸';
  if (theme === 'slate') return '◑';
  if (theme === 'night') return '🕯️';
  if (theme === 'dark') return '🌙';
  return '📜';
}

function getThemeLabel(theme) {
  if (theme === 'pink') return 'Pink';
  if (theme === 'slate') return 'Slate';
  if (theme === 'night') return 'Night Light';
  if (theme === 'dark') return 'Dark';
  return 'Sepia';
}

function getNextTheme(theme) {
  if (theme === 'sepia') return 'pink';
  if (theme === 'pink') return 'slate';
  if (theme === 'slate') return 'night';
  if (theme === 'night') return 'dark';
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

function getFontIndex(fontId) {
  const index = FONTS.findIndex((font) => font.id === fontId);
  if (index !== -1) return index;
  const defaultIndex = FONTS.findIndex((font) => font.id === 'rounded');
  return defaultIndex === -1 ? 0 : defaultIndex;
}

function getNextFont(index) {
  return (index + 1) % FONTS.length;
}

function applyFont(fontIdOrIndex) {
  currentFont = typeof fontIdOrIndex === 'number'
    ? fontIdOrIndex
    : getFontIndex(fontIdOrIndex);
  document.documentElement.style.setProperty('--content-font', FONTS[currentFont].stack);
  const toggle = document.getElementById('fontToggle');
  if (toggle) {
    toggle.title = 'Font: ' + FONTS[currentFont].label;
    const label = toggle.querySelector('.font-name');
    if (label) label.textContent = FONTS[currentFont].label;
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

const fontToggle = document.getElementById('fontToggle');
if (fontToggle) {
  fontToggle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  fontToggle.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const newFont = getNextFont(currentFont);
    applyFont(newFont);
    chrome.storage.local.set({ font: FONTS[newFont].id });
  });
}

chrome.storage.local.get(['theme', 'font'], (data) => {
  applyTheme(data.theme);
  applyFont(data.font);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue);
  }
  if (area === 'local' && changes.font) {
    applyFont(changes.font.newValue);
  }
});

// When the page is loaded
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.session.get(['selectedText'], (data) => {
    if (!data.selectedText) {
      showError('Text not found.');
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
          showError('Error: ' + chrome.runtime.lastError.message);
        }
      }
    });
  });
});

// Handle streaming response
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translationChunk') {
    // Process only chunks matching the active translation ID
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

// Show the non-AI translation note
function showFallbackNote() {
  const note = document.getElementById('fallbackNote');
  if (note) note.style.display = 'block';
}

function hideFallbackNote() {
  const note = document.getElementById('fallbackNote');
  if (note) note.style.display = 'none';
}

// Show error
function showError(message) {
  const content = document.getElementById('content');
  content.textContent = message;
  content.className = 'translation-content error';
}
