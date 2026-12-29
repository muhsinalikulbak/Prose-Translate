# Prose Translate

Free, fluent translations with a minimal interface.

_Screenshot placeholder: add a screenshot of the translation box here._

## Features

- Translate selected text from a floating button or right-click menu, including PDFs.
- AI translation with Google Gemini and NVIDIA NIM, plus Google Translate fallback.
- Five themes, five fonts, and adjustable font size.
- Turkish and English, with **Auto detect** for the source language.
- Settings page with dark, light, and sepia themes.
- Translation cache.
- Move, resize, and close the translation box with mouse, click-outside, or Esc.

## Installation

### Firefox / LibreWolf Installation

1. Download the signed `.xpi` (v1.0.0) directly, or use this URL:

   ```text
   https://github.com/muhsinalikulbak/Prose-Translate/raw/refs/heads/master/c88b42edc3c7480cb1bd-1.0.0.xpi
   ```

   Works in Firefox 140+ and LibreWolf.
2. Drag the downloaded `.xpi` onto the browser window.
3. Click **Add**.
4. To update, download a newer `.xpi` and drag it onto the browser.

### Chrome / Brave Installation

1. [Download the source ZIP directly](https://github.com/muhsinalikulbak/Prose-Translate/archive/refs/heads/master.zip), or download it with a command:

   ```bash
   curl -L -o prose-translate.zip https://github.com/muhsinalikulbak/Prose-Translate/archive/refs/heads/master.zip
   ```

2. Extract the ZIP.
3. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the extracted folder.

## Setup

The extension has no built-in API keys. Add your own Google Gemini or NVIDIA key; one key is enough, and other providers' keys do not work. Keys are stored only in your browser.

1. Open the extension settings page. It opens automatically on first install; you can also click the toolbar icon or use **Options**.
2. Get a free key from [Google AI Studio](https://aistudio.google.com/apikey) or [NVIDIA build](https://build.nvidia.com).
3. Paste the key into **API Key** and click **Save & Test**. Keys starting with `nvapi-` are saved as NVIDIA keys; all other keys are saved as Gemini keys. An empty field does not erase a saved key.
4. If both keys are saved, Gemini is tried first and NVIDIA after a Gemini failure. With only an NVIDIA key, NVIDIA is used directly.
5. Open **Advanced** to change models. Defaults: Gemini `gemini-3.8-flash`, backup `gemini-3.5-flash-lite`, NVIDIA `meta/llama-3.3-70b-instruct`.
6. Choose source and target languages and a theme, then click **Save**.
7. **Reset** removes saved API keys and resets settings; **Clear Cache** clears cached translations.

## Usage

- **Web page:** select text and click **Translate**.
- **PDFs and context menu:** select text, right-click, and choose **Translate**. The result window sends the full selected text without the translation box's 5000-character limit.
- **Translation box:** translates at most 5000 characters. Drag the header to move it, drag edges or corners to resize, use the gear for language settings, the font button to cycle fonts, `−`/`+` for font size, the theme button to cycle themes, and reset to restore defaults. Close it with the close button, Esc, or by clicking outside.
- **Languages:** Turkish and English; source can be **Auto detect**. Changing language in the translation box or result window saves immediately and retranslates. On the settings page, click **Save**.
- **Result window:** has theme, font, and language controls only.
- **Fallback note:** **Basic translation. Add an API key** opens settings when no key is saved; **Basic translation (AI unavailable)** appears when AI fails with a saved key.
- **Settings page theme:** the top-right button cycles Dark, Light, and Sepia.

## Privacy

- Translated text and web-page context (title, hostname, nearby block text) are sent to Google Gemini, NVIDIA NIM, or the Google Translate fallback depending on your keys and failures.
- Context-menu translations use a fixed `PDF` title and empty hostname and paragraph fields.
- API keys and translation cache are stored locally in `chrome.storage.local`; result-window selected text uses temporary `chrome.storage.session`. There is no extension server.
- On the free Gemini tier, Google may use content to improve its products and human reviewers may read it. Check each provider's terms and avoid sensitive text.
- The Google Translate fallback uses an unofficial endpoint and may stop working.

## Project structure

- `manifest.json` — Manifest V3 extension definition, permissions, and script load order.
- `src/background/background.js` — Service worker for translation providers, caching, retries, streaming, and the context menu.
- `src/content/content.js` — Selection handling, the translation box, controls, and message handling on web pages.
- `src/content/styles.js` — Shadow DOM styles for the translation box.
- `src/content/geometry.js` — Box positioning, dragging, resizing, and auto-fit logic.
- `src/shared/config.js` — Shared fonts, themes, layout defaults, model defaults, and hedge count.
- `src/shared/languages.js` — Language list, lookup helpers, and language select helpers.
- `src/options/options.html` — Settings page markup.
- `src/options/options.js` — Settings page logic.
- `src/result/result.html` — Standalone result window markup.
- `src/result/result.js` — Result window logic.
- `icons/icon.svg` — Source extension icon.
- `icons/icon16.png` — 16px extension icon.
- `icons/icon48.png` — 48px extension icon.
- `icons/icon128.png` — 128px extension icon.
- `AGENTS.md` — Project rules for contributors and coding agents.
- `README.md` — Project documentation.

## Adding a language

Add one entry to `LANGUAGES` in `src/shared/languages.js`. The options page, translation box, result window, prompts, cache keys, and Google Translate fallback all read from that list.

Example entry for German:

```js
{ id: 'German', code: 'de', label: 'Deutsch', aliases: ['almanca', 'german'] }
```

- `id` is stored in settings.
- `code` is used by the Google Translate fallback.
- `label` is shown in language selects.
- `aliases` allow matching saved values and legacy language names, ignoring case and Turkish accents.

No other file needs to change to add the language.

## Contributing

- Open an issue first for large changes.
- Fork the repository and create one branch per topic.
- Make one topic per pull request.
- There is no build step and no npm dependencies; keep the extension in plain JavaScript.
- Keep the UI minimal.
- Test translation on a web page and PDF, the translation-box and result-window controls, settings persistence, API key/fallback paths, and Reset.
- Include screenshots for UI changes.
- For local Firefox/LibreWolf testing, use `about:debugging#/runtime/this-firefox` to load `manifest.json` temporarily.
- By submitting a pull request, you agree that your contribution is licensed under the project license.

## License

Prose Translate is source-available under the [PolyForm Noncommercial 1.0.0](LICENSE) license. Commercial use requires permission.
