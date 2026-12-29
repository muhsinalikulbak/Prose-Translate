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
let currentTheme = 'dark';
let themeToggleButton = null;
let currentFont = 3;
let fontToggleButton = null;
let currentFontSize = 14;
let fontSizeLabel = null;
let resetButton = null;

const FONTS = [
  { id: 'sans', label: 'Sans', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
  { id: 'serif', label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Mono', stack: "'SFMono-Regular', Consolas, 'Courier New', monospace" },
  { id: 'rounded', label: 'Rounded', stack: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { id: 'comic', label: 'Comic', stack: "'Comic Sans MS', 'Chalkboard SE', cursive" }
];

const DEFAULT_THEME = 'dark';
const DEFAULT_FONT_ID = 'rounded';
const DEFAULT_FONT_SIZE = 14;
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 32;
const DEFAULT_BOX_WIDTH = 360;
const DEFAULT_BOX_HEIGHT = 200;
const MIN_BOX_WIDTH = 340;
const MIN_BOX_HEIGHT = 100;
const AUTO_FIT_TARGET_ASPECT = 1.6;
const MIN_AUTO_FIT_WIDTH = 340;
const MAX_AUTO_FIT_WIDTH = 560;
const MIN_AUTO_FIT_HEIGHT = 180;
const MAX_AUTO_FIT_HEIGHT = 560;
const AUTO_FIT_DEBOUNCE_MS = 120;

function getPreferredTheme(theme) {
  if (theme === 'sepia' || theme === 'pink' || theme === 'slate' || theme === 'night' || theme === 'dark') return theme;
  if (theme === 'light') return 'sepia';
  return DEFAULT_THEME;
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
  if (translationBox) {
    translationBox.dataset.theme = currentTheme;
  }
  if (themeToggleButton) {
    themeToggleButton.textContent = getThemeIcon(currentTheme);
    themeToggleButton.title = 'Theme: ' + getThemeLabel(currentTheme);
  }
}

function getFontIndex(fontId) {
  const index = FONTS.findIndex((font) => font.id === fontId);
  if (index !== -1) return index;
  const defaultIndex = FONTS.findIndex((font) => font.id === DEFAULT_FONT_ID);
  return defaultIndex === -1 ? 0 : defaultIndex;
}

function getNextFont(index) {
  return (index + 1) % FONTS.length;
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

function getScaledBoxDimensions(fontSize) {
  const margin = 8;
  const maxWidth = window.innerWidth - margin * 2;
  const maxHeight = window.innerHeight - margin * 2;
  const minWidth = Math.min(MIN_BOX_WIDTH, maxWidth);
  const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeight);
  const scale = fontSize / DEFAULT_FONT_SIZE;
  return {
    width: Math.max(minWidth, Math.min(maxWidth, DEFAULT_BOX_WIDTH * scale)),
    height: Math.max(minHeight, Math.min(maxHeight, DEFAULT_BOX_HEIGHT * scale))
  };
}

function resizeBoxForFont(previousSize, nextSize) {
  if (!translationBox || !shadowHost || !previousSize) return;
  const rect = translationBox.getBoundingClientRect();
  const margin = 8;
  const maxWidth = window.innerWidth - margin * 2;
  const maxHeight = window.innerHeight - margin * 2;
  const minWidth = Math.min(MIN_BOX_WIDTH, maxWidth);
  const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeight);
  const ratio = nextSize / previousSize;
  const width = Math.max(minWidth, Math.min(maxWidth, rect.width * ratio));
  const height = Math.max(minHeight, Math.min(maxHeight, rect.height * ratio));
  const left = parseFloat(shadowHost.style.left) || rect.left;
  const top = parseFloat(shadowHost.style.top) || rect.top;
  const clampedLeft = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
  const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

  translationBox.style.width = width + 'px';
  translationBox.style.height = height + 'px';
  shadowHost.style.left = clampedLeft + 'px';
  shadowHost.style.top = clampedTop + 'px';
  boxMovedByUser = true;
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

// Keep the position within the viewport
function clampToViewport(element, left, top, margin = 8) {
  const rect = element.getBoundingClientRect();
  const maxLeft = window.innerWidth - rect.width - margin;
  const maxTop = window.innerHeight - rect.height - margin;
  return {
    left: Math.max(margin, Math.min(left, maxLeft)),
    top: Math.max(margin, Math.min(top, maxTop))
  };
}

// Find the point near the selection
function getAnchorPoint(selection) {
  if (lastMouseX !== null && lastMouseY !== null) {
    return { x: lastMouseX, y: lastMouseY };
  }

  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
  return { x: rect.right, y: rect.bottom };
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

// Position the box within the viewport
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

    // Shift left if it overflows to the right
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - margin - width;
    }

    // Place above the anchor if there is no room below
    if (top + height > window.innerHeight - margin) {
      top = boxAnchor.y - height - 10;
    }
  }

  left = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
  top = Math.max(margin, Math.min(top, window.innerHeight - margin - height));

  shadowHost.style.left = left + 'px';
  shadowHost.style.top = top + 'px';
}

// Start dragging from the header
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

function getContentNaturalHeight(content, padding) {
  const range = document.createRange();
  range.selectNodeContents(content);
  const rect = range.getBoundingClientRect();
  const textHeight = rect.height > 0 ? rect.height : content.scrollHeight;
  return Math.ceil(textHeight + padding);
}

function autoFitBoxToContent() {
  if (!translationBox || !shadowHost || boxResizedByUser) return;

  const header = translationBox.querySelector('.translation-header');
  const content = translationBox.querySelector('.translation-content');
  if (!header || !content) return;

  const fallbackNote = translationBox.querySelector('.fallback-note');
  const headerHeight = header.getBoundingClientRect().height;
  const fallbackHeight = fallbackNote ? fallbackNote.getBoundingClientRect().height : 0;
  const contentStyle = window.getComputedStyle(content);
  const contentPadding = (parseFloat(contentStyle.paddingTop) || 0) + (parseFloat(contentStyle.paddingBottom) || 0);

  const margin = 8;
  const maxViewportWidth = Math.max(1, window.innerWidth - margin * 2);
  const maxViewportHeight = Math.max(1, window.innerHeight - margin * 2);
  const thresholdHeight = Math.min(maxViewportHeight, Math.min(window.innerHeight * 0.7, MAX_AUTO_FIT_HEIGHT));
  const minWidth = Math.min(MIN_AUTO_FIT_WIDTH, maxViewportWidth);
  const maxWidth = Math.min(MAX_AUTO_FIT_WIDTH, maxViewportWidth);
  const minHeight = Math.min(MIN_AUTO_FIT_HEIGHT, thresholdHeight);

  const candidateWidths = [];
  for (let width = minWidth; width < maxWidth; width += 40) {
    candidateWidths.push(width);
  }
  candidateWidths.push(maxWidth);

  let best = null;
  for (const width of candidateWidths) {
    translationBox.style.width = width + 'px';
    const contentHeight = getContentNaturalHeight(content, contentPadding);
    const naturalHeight = headerHeight + contentHeight + fallbackHeight;
    const fits = naturalHeight <= thresholdHeight + 0.5;
    const height = Math.min(thresholdHeight, Math.max(minHeight, naturalHeight));
    const aspect = width / height;
    const aspectPenalty = Math.abs(Math.log(aspect / AUTO_FIT_TARGET_ASPECT));
    const cost = aspectPenalty + (fits ? 0 : 10);
    const area = width * height;

    if (
      !best ||
      cost < best.cost - 0.001 ||
      (Math.abs(cost - best.cost) <= 0.001 && area < best.area)
    ) {
      best = { width, height, cost, area };
    }
  }

  translationBox.style.width = best.width + 'px';
  translationBox.style.height = best.height + 'px';

  const left = parseFloat(shadowHost.style.left) || 0;
  const top = parseFloat(shadowHost.style.top) || 0;
  const clampedLeft = Math.max(margin, Math.min(left, window.innerWidth - margin - best.width));
  const clampedTop = Math.max(margin, Math.min(top, window.innerHeight - margin - best.height));
  shadowHost.style.left = clampedLeft + 'px';
  shadowHost.style.top = clampedTop + 'px';
}

function scheduleAutoFit() {
  if (autoFitTimer !== null) clearTimeout(autoFitTimer);
  autoFitTimer = setTimeout(() => {
    autoFitTimer = null;
    autoFitBoxToContent();
  }, AUTO_FIT_DEBOUNCE_MS);
}

function cancelAutoFit() {
  if (autoFitTimer !== null) {
    clearTimeout(autoFitTimer);
    autoFitTimer = null;
  }
}

// Start resizing from corners or edges
function startResize(e, corner) {
  if (!shadowHost || !translationBox || !corner) return;

  isDragging = true;
  boxMovedByUser = true;
  boxResizedByUser = true;

  const startX = e.clientX;
  const startY = e.clientY;
  const startWidth = translationBox.getBoundingClientRect().width;
  const startHeight = translationBox.getBoundingClientRect().height;
  const startLeft = parseFloat(shadowHost.style.left) || 0;
  const startTop = parseFloat(shadowHost.style.top) || 0;
  const margin = 8;
  const previousUserSelect = document.body.style.userSelect;
  document.body.style.userSelect = 'none';

  const onMove = (ev) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    const maxWidthViewport = window.innerWidth - margin * 2;
    const maxHeightViewport = window.innerHeight - margin * 2;
    const minWidth = Math.min(MIN_BOX_WIDTH, maxWidthViewport);
    const minHeight = Math.min(MIN_BOX_HEIGHT, maxHeightViewport);

    let newLeft = startLeft;
    let newTop = startTop;
    let newWidth = startWidth;
    let newHeight = startHeight;

    if (corner.includes('e')) {
      newWidth = Math.min(startWidth + dx, window.innerWidth - margin - startLeft);
    }
    if (corner.includes('w')) {
      const rightEdge = startLeft + startWidth;
      newWidth = Math.min(startWidth - dx, rightEdge - margin);
      newWidth = Math.max(newWidth, minWidth);
      newLeft = rightEdge - newWidth;
    }
    if (corner.includes('s')) {
      newHeight = Math.min(startHeight + dy, window.innerHeight - margin - startTop);
    }
    if (corner.includes('n')) {
      const bottomEdge = startTop + startHeight;
      newHeight = Math.min(startHeight - dy, bottomEdge - margin);
      newHeight = Math.max(newHeight, minHeight);
      newTop = bottomEdge - newHeight;
    }

    newWidth = Math.max(newWidth, minWidth);
    newHeight = Math.max(newHeight, minHeight);

    translationBox.style.width = newWidth + 'px';
    translationBox.style.height = newHeight + 'px';
    shadowHost.style.left = newLeft + 'px';
    shadowHost.style.top = newTop + 'px';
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
      width: min(360px, calc(100vw - 16px));
      height: 200px;
      min-width: min(${MIN_BOX_WIDTH}px, calc(100vw - 16px));
      min-height: min(${MIN_BOX_HEIGHT}px, calc(100vh - 16px));
      max-width: calc(100vw - 16px);
      max-height: calc(100vh - 16px);
      position: relative;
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
    .translation-box[data-theme="pink"] {
      --bg: #fff1f6;
      --text: #4a2733;
      --header-bg: #ffe0eb;
      --border: #f4bdd0;
      --muted: #9a6578;
      --error-bg: #fee2e2;
      --error-text: #b42340;
      --error-border: #f3a6b8;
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
    .translation-box[data-theme="night"] {
      --bg: #1a120b;
      --text: #f4d7ad;
      --header-bg: #261b10;
      --border: #42301c;
      --muted: #b89467;
      --error-bg: #3b1d14;
      --error-text: #ff9d7a;
      --error-border: #6d3221;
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
      gap: 2px;
    }
    .close-button,
    .theme-toggle,
    .font-toggle,
    .reset-button,
    .font-size-button {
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
    .font-toggle {
      width: auto;
      padding: 0 5px;
      gap: 3px;
      font-size: 12px;
      font-weight: 600;
    }
    .font-icon {
      font-size: 13px;
      font-weight: 700;
      font-family: Georgia, 'Times New Roman', serif;
    }
    .font-name {
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
    }
    .font-size-controls {
      display: flex;
      align-items: center;
      gap: 1px;
    }
    .font-size-button {
      width: 20px;
      height: 24px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1;
    }
    .font-size-value {
      min-width: 18px;
      text-align: center;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      user-select: none;
    }
    .reset-button {
      font-size: 15px;
      line-height: 1;
    }
    .close-button:hover,
    .theme-toggle:hover,
    .font-toggle:hover,
    .reset-button:hover,
    .font-size-button:hover {
      background: var(--border);
      color: var(--text);
    }
    .resize-handle {
      position: absolute;
      width: 14px;
      height: 14px;
      z-index: 10;
    }
    .resize-handle.nw { top: 0; left: 0; cursor: nwse-resize; }
    .resize-handle.ne { top: 0; right: 0; cursor: nesw-resize; }
    .resize-handle.sw { bottom: 0; left: 0; cursor: nesw-resize; }
    .resize-handle.se { bottom: 0; right: 0; cursor: nwse-resize; }
    .resize-handle.n { top: 0; left: 14px; right: 14px; width: auto; height: 6px; cursor: ns-resize; }
    .resize-handle.s { bottom: 0; left: 14px; right: 14px; width: auto; height: 6px; cursor: ns-resize; }
    .resize-handle.w { left: 0; top: 14px; bottom: 14px; width: 6px; height: auto; cursor: ew-resize; }
    .resize-handle.e { right: 0; top: 14px; bottom: 14px; width: 6px; height: auto; cursor: ew-resize; }
    .translation-content {
      padding: 16px;
      white-space: pre-wrap;
      word-wrap: break-word;
      overflow-y: auto;
      flex: 1 1 auto;
      min-height: 0;
      color: var(--text);
      font-family: var(--content-font, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
      font-size: var(--content-font-size, 14px);
      font-weight: 700;
    }
    .loading {
      display: block;
      text-align: center;
      color: var(--muted);
      font-style: italic;
      background: linear-gradient(90deg, var(--muted) 0%, var(--muted) 35%, var(--text) 50%, var(--muted) 65%, var(--muted) 100%);
      background-size: 200% 100%;
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
      animation: prose-loading-shimmer 1.4s linear infinite;
    }
    @keyframes prose-loading-shimmer {
      0% {
        background-position: 100% 0;
      }
      100% {
        background-position: -100% 0;
      }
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
      font-weight: 400;
      color: var(--muted);
      padding: 0 16px 12px;
    }
  `;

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
        <button class="close-button">×</button>
      </div>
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
    if (e.target.closest('.close-button, .theme-toggle, .font-toggle, .reset-button, .font-size-controls')) return;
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

  // Refresh theme, font, and font size settings
  chrome.storage.local.get(['theme', 'font', 'fontSize'], (data) => {
    applyTheme(data.theme);
    applyFont(data.font);
    applyFontSize(data.fontSize);
  });

  // Keep within the viewport as the size changes
  boxResizeObserver = new ResizeObserver(() => {
    positionBox(true);
  });
  boxResizeObserver.observe(translationBox);

  positionBox(true);

  // Send the translation request
  requestTranslation(text, selection);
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

// Translation request
function requestTranslation(text, selection) {
  if (!chrome.runtime?.id) {
    showError('Extension reloaded, please refresh the page');
    return;
  }

  // Limit text to 5000 characters
  const limitedText = text.length > 5000 ? text.substring(0, 5000) : text;

  // Compute context at translation time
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
function showFallbackNote() {
  if (!translationBox) return;
  if (translationBox.querySelector('.fallback-note')) return;
  const note = document.createElement('div');
  note.className = 'fallback-note';
  note.textContent = 'Basic translation (AI unavailable)';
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
        showFallbackNote();
        scheduleAutoFit();
      }
    }
  }
});
