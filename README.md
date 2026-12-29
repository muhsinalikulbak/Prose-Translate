# Prose Translate

Free, fluent translations with a minimal interface.

_Screenshot placeholder: add a screenshot of the translation box here._

## Features

- Translate selected text on any web page from a small floating button.
- Right-click a selection and choose **Translate** to open the translation in a popup window, which also works for PDFs.
- Streaming translation results with automatic box sizing, dragging, and resizing from any corner or edge.
- Translation cache to avoid repeating identical requests.
- Multiple backends: Google Gemini primary and backup models, optional NVIDIA NIM, and a non-AI Google Translate fallback.
- Five themes (Sepia, Pink, Slate, Night Light, Dark), five fonts (Sans, Serif, Mono, Rounded, Comic), and adjustable font size.
- Source and target language selects in the extension settings, the translation box, and the result window.
- Changing a language in the translation box or result window saves the setting and immediately retranslates the same text.
- Keyboard and mouse conveniences: press Esc to close the box, click outside to dismiss it, and reset appearance settings to defaults.

## Installation

1. Clone this repository.
2. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select this project folder.

## Setup

1. Get a free Google Gemini API key from Google AI Studio.
2. Open the extension settings page and paste the key into **API Key**.
3. Optionally add an **NVIDIA API Key** and **NVIDIA Model** for the NVIDIA NIM fallback.
4. Review the model fields:
   - The default primary model is `gemini-3.8-flash`.
   - The default backup model is `gemini-3.5-flash-lite`.
   - You can enter another model name for either field.
5. Choose the source and target languages, then click **Save**.

## Usage

- **Translate selected text:** select text on a page and click the **Translate** button that appears near the selection.
- **PDFs and context menu:** select text, right-click, and choose **Translate**. A result window opens with the translation.
- **Translation box controls:**
  - Drag the header to move the box.
  - Use the gear button to open the language settings row.
  - Use the font button to cycle fonts, the `−` / `+` buttons to change font size, and the reset button to restore defaults.
  - Use the theme button to cycle themes and the close button to close the box.
  - Drag any resize handle to resize the box.
- **Language settings:** choose a source language (`Auto detect` or a supported language) and a target language from the gear row in the translation box, the gear button in the result window, or the extension settings page. Changing a select saves the setting and retranslates the same text.
- The result window also has theme, font, and language controls.

## Privacy

- The selected text, page title, hostname, and nearby paragraph text are sent to Google Gemini for translation.
- If you configure an NVIDIA NIM key, the text and context are also sent to NVIDIA when Gemini fails.
- On the free Gemini tier, Google may use this content to improve its products, and human reviewers may read it. Do not translate sensitive text.
- If AI translation fails, the selected text is sent to an unofficial Google Translate endpoint as a fallback. That endpoint may stop working at any time.
- API keys and the translation cache are stored locally in your browser. The extension does not run its own server.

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
- Test manually before submitting:
  - Select text on a normal web page and translate it.
  - Translate a PDF selection through the context menu.
  - Try theme, font, font size, reset, drag, resize, and close.
  - Change source and target languages in the box, result window, and options page.
  - Test with and without API keys, including the fallback path.
  - Reload the extension and confirm settings persist.
- Include screenshots for UI changes.
- By submitting a pull request, you agree that your contribution is licensed under the project license.

## License

Prose Translate is source-available under the [PolyForm Noncommercial 1.0.0](LICENSE) license. Commercial use requires permission.
