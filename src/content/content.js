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
let boxResizedByUser = false;
let autoFitTimer = null;
let translationStarted = false;
let boxAnchor = { x: 0, y: 0 };
let boxResizeObserver = null;
let currentTheme = DEFAULT_THEME;
let themeToggleButton = null;
let currentFont = getFontIndex(DEFAULT_FONT_ID);
let fontToggleButton = null;
let currentFontSize = DEFAULT_FONT_SIZE;
let fontSizeLabel = null;
let resetButton = null;
let currentText = '';
let currentPageContext = null;
let sourceLanguageSelect = null;
let targetLanguageSelect = null;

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

function applyFont(fontIdOrIndex) {
  currentFont = typeof fontIdOrIndex === 'number'
    ? fontIdOrIndex
    : getFontIndex(fontIdOrIndex);
  if (translationBox) {
    translationBox.style.setProperty('--content-font', FONTS[currentFont].stack);
  }
  if (fontToggleButton) {
    fontToggleButton.title = 'Font: ' + FONTS[currentFont].label;
    const label = fontToggleButton.querySelector('.font-name');
    if (label) label.textContent = FONTS[currentFont].label;
  }
}

function clampFontSize(size) {
  const numeric = Number(size);
  if (!Number.isFinite(numeric)) return DEFAULT_FONT_SIZE;
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(numeric)));
}

function applyFontSize(value, options = {}) {
  const previous = currentFontSize;
  const target = options.delta ? previous + value : value;
  const next = clampFontSize(target);
  currentFontSize = next;

  if (translationBox) {
    translationBox.style.setProperty('--content-font-size', currentFontSize + 'px');
    if (options.resize !== false && next !== previous) {
      resizeBoxForFont(previous, next);
    }
  }
  if (fontSizeLabel) {
    fontSizeLabel.textContent = String(currentFontSize);
  }
}

function resetBoxDefaults() {
  cancelAutoFit();
  applyTheme(DEFAULT_THEME);
  applyFont(DEFAULT_FONT_ID);
  applyFontSize(DEFAULT_FONT_SIZE, { resize: false });
  chrome.storage.local.set({
    theme: DEFAULT_THEME,
    font: DEFAULT_FONT_ID,
    fontSize: DEFAULT_FONT_SIZE
  });

  boxResizedByUser = false;

  if (!translationBox || !shadowHost) return;

  const content = translationBox.querySelector('.translation-content');
  const hasContent = content && content.textContent.trim() !== '' && !content.querySelector('.loading');
  if (hasContent) {
    autoFitBoxToContent();
    return;
  }

  const margin = 8;
  const size = getScaledBoxDimensions(DEFAULT_FONT_SIZE);
  translationBox.style.width = size.width + 'px';
  translationBox.style.height = size.height + 'px';

  const left = parseFloat(shadowHost.style.left) || 0;
  const top = parseFloat(shadowHost.style.top) || 0;
  const clampedLeft = Math.max(margin, Math.min(left, window.innerWidth - margin - size.width));
  const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - margin - size.height));
  shadowHost.style.left = clampedLeft + 'px';
  shadowHost.style.top = clampedTop + 'px';
}

chrome.storage.local.get(['theme', 'font', 'fontSize'], (data) => {
  applyTheme(data.theme);
  applyFont(data.font);
  applyFontSize(data.fontSize);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue);
  }
  if (area === 'local' && changes.font) {
    applyFont(changes.font.newValue);
  }
  if (area === 'local' && changes.fontSize) {
    applyFontSize(changes.fontSize.newValue);
  }
});

// Get the text of the nearest block element containing the selection
function getBlockElementText(selection) {
  const range = selection.getRangeAt(0);
  let element = range.commonAncestorContainer;
  
  // Move up to the parent if this is a text node
  if (element.nodeType === Node.TEXT_NODE) {
    element = element.parentElement;
  }
  
  // Find the nearest block element
  const blockElement = element.closest('p, li, blockquote, div');
  if (!blockElement) {
    return '';
  }
  
  let text = blockElement.innerText || '';
  
  // Trim around the selection, up to 600 characters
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

// Capture page context at translation time
function getPageContext(selection) {
  return {
    title: document.title,
    hostname: window.location.hostname,
    paragraph: getBlockElementText(selection)
  };
}

// Create the selection button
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

// Listen for selections
document.addEventListener('mouseup', (e) => {
  // Prevent the button from reappearing after closing with ×
  if (suppressNextMouseup) {
    suppressNextMouseup = false;
    return;
  }

  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  // Do not show the button after dragging or on mouseup inside the box
  if (isDragging) return;
  const path = e.composedPath ? e.composedPath() : [];
  if (shadowHost && (path.includes(shadowHost) || shadowHost.contains(e.target))) return;

  const selection = window.getSelection();
  const text = selection.toString().trim();

  // Do not hide the button if the event came from the button itself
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

// Open the translation box
function openTranslationBox(text, selection) {
  if (translationBox) {
    closeTranslationBox();
  }

  // Create a new translation ID
  currentTranslationId = Date.now() + Math.random();
  translationStarted = false;
  boxMovedByUser = false;
  boxResizedByUser = false;
  cancelAutoFit();
  isDragging = false;

  currentText = text;
  currentPageContext = getPageContext(selection);

  const anchor = getAnchorPoint(selection);
  boxAnchor = anchor;

  // Create the Shadow DOM host
  shadowHost = document.createElement('div');
  shadowHost.style.cssText = `
    position: fixed;
    left: ${anchor.x + 5}px;
    top: ${anchor.y + 10}px;
    z-index: 2147483647;
  `;

  // Create the shadow root
  shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  // Styles and content inside the Shadow DOM
  const style = document.createElement('style');
  style.textContent = TRANSLATION_BOX_STYLES;

  const box = document.createElement('div');
  box.className = 'translation-box';
  box.dataset.theme = currentTheme;
  const initialSize = getScaledBoxDimensions(currentFontSize);
  box.style.width = initialSize.width + 'px';
  box.style.height = initialSize.height + 'px';
  box.style.setProperty('--content-font-size', currentFontSize + 'px');
  box.innerHTML = `
    <div class="translation-header">
      <span class="translation-title">Translate</span>
      <div class="header-actions">
        <button class="font-toggle" title="Font: Rounded"><span class="font-icon">Aa</span><span class="font-name">Rounded</span></button>
        <div class="font-size-controls">
          <button class="font-size-button size-decrease" title="Decrease font size">−</button>
          <span class="font-size-value" title="Font size">14</span>
          <button class="font-size-button size-increase" title="Increase font size">+</button>
        </div>
        <button class="reset-button" title="Reset to defaults">↺</button>
        <button class="theme-toggle" title="Theme: Dark">🌙</button>
        <button class="settings-toggle" title="Language settings">⚙</button>
        <button class="close-button">×</button>
      </div>
    </div>
    <div class="settings-row" hidden>
      <label class="settings-field">
        <span>Source</span>
        <select class="source-language-select"></select>
      </label>
      <label class="settings-field">
        <span>Target</span>
        <select class="target-language-select"></select>
      </label>
    </div>
    <div class="translation-content">
      <span class="loading">Translating...</span>
    </div>
    <div class="resize-handle n" data-corner="n"></div>
    <div class="resize-handle s" data-corner="s"></div>
    <div class="resize-handle w" data-corner="w"></div>
    <div class="resize-handle e" data-corner="e"></div>
    <div class="resize-handle nw" data-corner="nw"></div>
    <div class="resize-handle ne" data-corner="ne"></div>
    <div class="resize-handle sw" data-corner="sw"></div>
    <div class="resize-handle se" data-corner="se"></div>
  `;

  // Dragging (excluding header buttons and font size controls)
  const header = box.querySelector('.translation-header');
  header.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.close-button, .theme-toggle, .font-toggle, .reset-button, .font-size-controls, .settings-toggle, .settings-row')) return;
    e.preventDefault();
    e.stopPropagation();
    startDrag(e);
  });

  // Font toggle button
  fontToggleButton = box.querySelector('.font-toggle');
  fontToggleButton.title = 'Font: ' + FONTS[currentFont].label;
  const fontNameLabel = fontToggleButton.querySelector('.font-name');
  if (fontNameLabel) fontNameLabel.textContent = FONTS[currentFont].label;
  fontToggleButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  fontToggleButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  fontToggleButton.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const newFont = getNextFont(currentFont);
    applyFont(newFont);
    chrome.storage.local.set({ font: FONTS[newFont].id });
  });
  box.style.setProperty('--content-font', FONTS[currentFont].stack);

  // Font size controls
  fontSizeLabel = box.querySelector('.font-size-value');
  fontSizeLabel.textContent = String(currentFontSize);
  const decreaseFontButton = box.querySelector('.size-decrease');
  const increaseFontButton = box.querySelector('.size-increase');

  const handleFontSizeChange = (delta) => {
    applyFontSize(delta, { delta: true });
    chrome.storage.local.set({ fontSize: currentFontSize });
  };

  decreaseFontButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  decreaseFontButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  decreaseFontButton.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    handleFontSizeChange(-1);
  });

  increaseFontButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  increaseFontButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  increaseFontButton.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    handleFontSizeChange(1);
  });

  // Reset button
  resetButton = box.querySelector('.reset-button');
  resetButton.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  resetButton.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  resetButton.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    resetBoxDefaults();
  });

  // Theme toggle button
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

  // Language settings
  const settingsToggle = box.querySelector('.settings-toggle');
  const settingsRow = box.querySelector('.settings-row');
  settingsToggle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  settingsToggle.addEventListener('mouseup', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  settingsToggle.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    settingsRow.hidden = !settingsRow.hidden;
    scheduleAutoFit();
  });

  sourceLanguageSelect = box.querySelector('.source-language-select');
  targetLanguageSelect = box.querySelector('.target-language-select');
  populateLanguageSelect(sourceLanguageSelect, true);
  populateLanguageSelect(targetLanguageSelect, false);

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
      retranslateTranslation();
    });
  });
  targetLanguageSelect.addEventListener('change', () => {
    chrome.storage.local.set({ targetLanguage: targetLanguageSelect.value }, () => {
      retranslateTranslation();
    });
  });

  // Resize handles
  box.querySelectorAll('.resize-handle').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      startResize(e, handle.dataset.corner);
    });
  });

  // Close button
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

  // Refresh theme, font, font size, and language settings
  chrome.storage.local.get(['theme', 'font', 'fontSize', 'sourceLanguage', 'targetLanguage'], (data) => {
    applyTheme(data.theme);
    applyFont(data.font);
    applyFontSize(data.fontSize);
    sourceLanguageSelect.value = getSourceLanguage(data.sourceLanguage);
    targetLanguageSelect.value = getTargetLanguage(data.targetLanguage);
  });

  // Keep within the viewport as the size changes
  boxResizeObserver = new ResizeObserver(() => {
    positionBox(true);
  });
  boxResizeObserver.observe(translationBox);

  positionBox(true);

  // Send the translation request
  requestTranslation();
}

// Close the translation box
function closeTranslationBox() {
  if (boxResizeObserver) {
    boxResizeObserver.disconnect();
    boxResizeObserver = null;
  }
  cancelAutoFit();
  if (shadowHost) {
    shadowHost.remove();
    shadowHost = null;
    shadowRoot = null;
    translationBox = null;
    themeToggleButton = null;
    fontToggleButton = null;
    fontSizeLabel = null;
    resetButton = null;
    sourceLanguageSelect = null;
    targetLanguageSelect = null;
    currentTranslationId = null;
    translationStarted = false;
  }
}

// Close the box and hide the button when clicking outside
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

// Close with Esc
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && translationBox) {
    closeTranslationBox();
  }
});

// Retranslate with the current language settings
function retranslateTranslation() {
  if (!translationBox) return;
  currentTranslationId = Date.now() + Math.random();
  translationStarted = false;
  const existingNote = translationBox.querySelector('.fallback-note');
  if (existingNote) existingNote.remove();
  const content = translationBox.querySelector('.translation-content');
  content.textContent = '';
  const loading = document.createElement('span');
  loading.className = 'loading';
  loading.textContent = 'Translating...';
  content.appendChild(loading);
  requestTranslation();
}

// Translation request
function requestTranslation() {
  if (!chrome.runtime?.id) {
    showError('Extension reloaded, please refresh the page');
    return;
  }

  // Limit text to 5000 characters
  const text = currentText;
  const limitedText = text.length > 5000 ? text.substring(0, 5000) : text;

  const context = currentPageContext;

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
          showError('Error: ' + chrome.runtime.lastError.message);
        }
      }
    });
  });
}

// Show error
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

// Show the non-AI translation note
function showFallbackNote(noApiKey) {
  if (!translationBox) return;
  if (translationBox.querySelector('.fallback-note')) return;
  const note = document.createElement('div');
  note.className = 'fallback-note';
  note.textContent = noApiKey
    ? 'Basic translation. Add an API key'
    : 'Basic translation (AI unavailable)';
  if (noApiKey) {
    note.classList.add('clickable');
    note.title = 'Open settings';
    note.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      chrome.runtime.sendMessage({ type: 'openOptions' }, () => {
        void chrome.runtime.lastError;
      });
    });
  }
  translationBox.appendChild(note);
}

// Handle streaming response
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translationChunk') {
    // Process only chunks matching the active translation ID (if present)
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
          scheduleAutoFit();
        }
        return;
      }

      if (message.chunk) {
        content.textContent += message.chunk;
        translationStarted = true;
        scheduleAutoFit();
      }

      if (message.fallback) {
        showFallbackNote(message.noApiKey);
        scheduleAutoFit();
      }
    }
  }
});
