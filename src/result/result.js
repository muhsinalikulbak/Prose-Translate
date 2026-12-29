let currentTranslationId = null;
let translationStarted = false;
let currentTheme = DEFAULT_THEME;
let currentFont = getFontIndex(DEFAULT_FONT_ID);
let currentText = '';

function applyTheme(theme) {
  currentTheme = getPreferredTheme(theme);
  document.documentElement.dataset.theme = currentTheme;
  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.textContent = getThemeIcon(currentTheme);
    toggle.title = 'Theme: ' + getThemeLabel(currentTheme);
  }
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

const settingsToggle = document.getElementById('settingsToggle');
const settingsRow = document.getElementById('settingsRow');
if (settingsToggle && settingsRow) {
  settingsToggle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  settingsToggle.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    settingsRow.hidden = !settingsRow.hidden;
  });
}

const sourceLanguageSelect = document.getElementById('sourceLanguage');
const targetLanguageSelect = document.getElementById('targetLanguage');
populateLanguageSelect(sourceLanguageSelect, true);
populateLanguageSelect(targetLanguageSelect, false);

const fallbackNote = document.getElementById('fallbackNote');
if (fallbackNote) {
  fallbackNote.addEventListener('click', () => {
    if (!fallbackNote.classList.contains('clickable')) return;
    chrome.runtime.sendMessage({ type: 'openOptions' }, () => {
      void chrome.runtime.lastError;
    });
  });
}

[sourceLanguageSelect, targetLanguageSelect].forEach((select) => {
  select.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });
  select.addEventListener('mouseup', (e) => {
    e.stopPropagation();
  });
});

sourceLanguageSelect.addEventListener('change', () => {
  chrome.storage.local.set({ sourceLanguage: sourceLanguageSelect.value }, () => {
    retranslateResult();
  });
});
targetLanguageSelect.addEventListener('change', () => {
  chrome.storage.local.set({ targetLanguage: targetLanguageSelect.value }, () => {
    retranslateResult();
  });
});

chrome.storage.local.get(['theme', 'font', 'sourceLanguage', 'targetLanguage'], (data) => {
  applyTheme(data.theme);
  applyFont(data.font);
  sourceLanguageSelect.value = getSourceLanguage(data.sourceLanguage);
  targetLanguageSelect.value = getTargetLanguage(data.targetLanguage);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue);
  }
  if (area === 'local' && changes.font) {
    applyFont(changes.font.newValue);
  }
});

function sendTranslationRequest() {
  const requestId = currentTranslationId;
  const message = {
    type: 'translate',
    text: currentText,
    context: {
      title: 'PDF',
      hostname: '',
      paragraph: ''
    },
    translationId: requestId
  };

  chrome.runtime.sendMessage(message, (response) => {
    if (chrome.runtime.lastError) {
      if (currentTranslationId === requestId && !translationStarted) {
        showError('Error: ' + chrome.runtime.lastError.message);
      }
    }
  });
}

function retranslateResult() {
  if (!currentText) return;
  currentTranslationId = Date.now() + Math.random();
  translationStarted = false;
  hideFallbackNote();
  const content = document.getElementById('content');
  content.textContent = '';
  content.className = 'translation-content';
  const loading = document.createElement('span');
  loading.className = 'loading';
  loading.textContent = 'Loading...';
  content.appendChild(loading);
  sendTranslationRequest();
}

// When the page is loaded
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.session.get(['selectedText'], (data) => {
    if (!data.selectedText) {
      showError('Text not found.');
      return;
    }

    currentText = data.selectedText;
    currentTranslationId = Date.now() + Math.random();
    sendTranslationRequest();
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
      showFallbackNote(message.noApiKey);
    }
  }
});

// Show the non-AI translation note
function showFallbackNote(noApiKey) {
  const note = document.getElementById('fallbackNote');
  if (!note) return;
  note.textContent = noApiKey
    ? 'Basic translation. Add an API key'
    : 'Basic translation (AI unavailable)';
  note.classList.toggle('clickable', Boolean(noApiKey));
  note.title = noApiKey ? 'Open settings' : '';
  note.style.display = 'block';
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
