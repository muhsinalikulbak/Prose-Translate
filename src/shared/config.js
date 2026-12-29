const FONTS = [
  { id: 'sans', label: 'Sans', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
  { id: 'serif', label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Mono', stack: "'SFMono-Regular', Consolas, 'Courier New', monospace" },
  { id: 'rounded', label: 'Rounded', stack: "'Trebuchet MS', 'Segoe UI', sans-serif" },
  { id: 'comic', label: 'Comic', stack: "'Comic Sans MS', 'Chalkboard SE', cursive" }
];

const THEMES = [
  { id: 'sepia', icon: '📜', label: 'Sepia' },
  { id: 'pink', icon: '🌸', label: 'Pink' },
  { id: 'slate', icon: '◑', label: 'Slate' },
  { id: 'night', icon: '🕯️', label: 'Night Light' },
  { id: 'dark', icon: '🌙', label: 'Dark' }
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

const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_BACKUP_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_NVIDIA_MODEL = 'meta/llama-3.3-70b-instruct';
const HEDGE_COPIES = 1;

function getPreferredTheme(theme) {
  if (THEMES.some((item) => item.id === theme)) return theme;
  if (theme === 'light') return 'sepia';
  return DEFAULT_THEME;
}

function getThemeIcon(theme) {
  const item = THEMES.find((entry) => entry.id === theme);
  return item ? item.icon : '📜';
}

function getThemeLabel(theme) {
  const item = THEMES.find((entry) => entry.id === theme);
  return item ? item.label : 'Sepia';
}

function getNextTheme(theme) {
  const index = THEMES.findIndex((entry) => entry.id === theme);
  if (index === -1) return 'sepia';
  return THEMES[(index + 1) % THEMES.length].id;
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
