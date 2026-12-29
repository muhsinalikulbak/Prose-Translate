const TRANSLATION_BOX_STYLES = `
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
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .close-button,
    .theme-toggle,
    .font-toggle,
    .reset-button,
    .font-size-button,
    .settings-toggle {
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
    .settings-toggle {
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
    .font-size-button:hover,
    .settings-toggle:hover {
      background: var(--border);
      color: var(--text);
    }
    .settings-row {
      display: flex;
      gap: 8px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--border);
      background: var(--header-bg);
    }
    .settings-row[hidden] {
      display: none;
    }
    .settings-field {
      display: flex;
      align-items: center;
      gap: 4px;
      flex: 1 1 0;
      min-width: 0;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      white-space: nowrap;
    }
    .settings-field select {
      flex: 1 1 auto;
      min-width: 0;
      font: inherit;
      font-size: 11px;
      padding: 2px 4px;
      border: 1px solid var(--border);
      border-radius: 4px;
      background: var(--bg);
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
    .fallback-note.clickable {
      cursor: pointer;
      text-decoration: underline;
    }
  `;
