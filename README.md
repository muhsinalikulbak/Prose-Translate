# Prose Translate

Free, fluent translations with a minimal interface.

_Screenshot placeholder: add a screenshot of the translation box here._

## Features

- Translate selected text on any web page from a small floating button.
- Right-click a selection and choose **Translate** to open the translation in a popup window, which also works for PDFs.
- Streaming translation results with automatic box sizing, dragging, and resizing from any edge or corner in the translation box.
- Translation cache to avoid repeating identical successful AI requests.
- AI providers: Google Gemini (primary and backup models) and NVIDIA NIM. NVIDIA works alone or after Gemini when both keys are saved.
- Basic Google Translate fallback when no API key is saved or all configured AI providers fail.
- No built-in API keys: each user adds their own Google Gemini or NVIDIA key, and one key is enough.
- Five themes (Sepia, Pink, Slate, Night Light, Dark), five fonts (Sans, Serif, Mono, Rounded, Comic), and adjustable font size in the translation box.
- Settings page with dark, light, and sepia themes (dark by default).
- Supported languages: Turkish and English, with **Auto detect** for the source language.
- Source and target language selects in the extension settings, the translation box, and the result window.
- Changing a language in the translation box or result window saves the setting and immediately retranslates the same text. On the settings page, changes take effect after clicking **Save**.
- The translation box translates at most 5000 characters at a time.
- Keyboard and mouse conveniences for the translation box: press Esc or click outside to close it, drag to move it, resize it, and reset appearance settings to defaults.
- When no API key is saved, the fallback note **Basic translation. Add an API key** opens the settings page when clicked.
- **Reset** on the settings page also removes saved API keys.

## Installation

1. Clone the repository and enter the project folder:

   ```bash
   git clone git@github.com:muhsinalikulbak/Prose-Translate.git
   cd Prose-Translate
   ```

   If you do not have Git, use **Code → Download ZIP** on the GitHub repository page, extract the ZIP, and open the extracted folder.

2. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that contains `manifest.json` (the `Prose-Translate` project folder after cloning or extracting).

## Firefox / LibreWolf

1. Clone the repository and enter the project folder (Git is required; the **Download ZIP** option will not work for this method):

   ```bash
   git clone git@github.com:muhsinalikulbak/Prose-Translate.git
   cd Prose-Translate
   ```

2. Build the package onto the Desktop with one command.

   Linux/macOS:

   ```bash
   git archive --format=zip -o "$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")/prose-translate.xpi" HEAD manifest.json src icons
   ```

   Windows PowerShell:

   ```powershell
   git archive --format=zip -o "$([Environment]::GetFolderPath('Desktop'))/prose-translate.xpi" HEAD manifest.json src icons
   ```

3. In `about:config`, set `xpinstall.signatures.required` to `false`. **Warning:** this allows any unsigned add-on. This method works in LibreWolf, Firefox Developer Edition, Nightly, and ESR, but not in the regular Firefox release.
4. Drag `prose-translate.xpi` from the Desktop onto the browser window and approve.
5. **Updating (optional):** run `git pull`, run the same package command again, then drag the new `prose-translate.xpi` onto the browser window.

### Regular Firefox (temporary load)

As an alternative for regular Firefox, load the extension temporarily:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...** and select `manifest.json` in the project folder.
3. Temporary add-ons are removed when the browser restarts; repeat these steps after a restart or code change.

## Setup

The extension does not include built-in API keys. For AI translation, each user needs their own Google Gemini or NVIDIA API key; one key is enough. Keys are free to get within each provider's free-tier limits. Other providers' keys do not work. In the API settings, only the model names have defaults.

1. Open the extension settings page. It opens automatically on first install; you can also click the toolbar icon or use the extension's **Options** menu item.
2. Click one of the **Get a free key** links to get a Google Gemini key (Google AI Studio) or an NVIDIA key (NVIDIA build).
3. Paste the key into **API Key** and click **Save & Test**:
   - Keys starting with `nvapi-` are saved as NVIDIA keys. All other keys are saved as Google Gemini keys.
   - The Gemini test checks the key and the configured primary model without generating text.
   - The NVIDIA test sends a small chat request.
   - The status area shows the detected provider and either a success message or the API error message.
   - An empty field does not erase an existing saved key.
4. Saved providers are listed below the field, each with a **Remove** button.
5. If both keys are saved, Gemini is tried first and NVIDIA is tried after Gemini fails. If only an NVIDIA key is saved, NVIDIA is used directly.
6. Open **Advanced** to review or change the model fields:
   - Default primary Gemini model: `gemini-3.8-flash`.
   - Default backup Gemini model: `gemini-3.5-flash-lite`.
   - Default NVIDIA model: `meta/llama-3.3-70b-instruct`.
7. Choose the source and target languages and translation theme, then click **Save**. Changing these settings on this page does not retranslate automatically.
8. Use the top-right theme button on the settings page to cycle its theme between **Dark** (default), **Light**, and **Sepia**.
9. **Reset** removes saved API keys and resets settings; **Clear Cache** clears cached translations.

## Usage

- **Translate selected text:** select text on a web page and click the **Translate** button that appears near the selection. The translation box translates at most 5000 characters from a selection; longer selections are truncated for the request.
- **PDFs and context menu:** select text, right-click, and choose **Translate**. A result window opens with the translation. The result window sends the full selected text without the translation box's 5000-character limit.
- **Translation box controls:**
  - Drag the header to move the box.
  - Use the gear button to open the language settings row.
  - Use the font button to cycle fonts, the `−` / `+` buttons to change font size, and the reset button to restore default theme, font, and font size and re-fit the box.
  - Use the theme button to cycle themes and the close button to close the box.
  - Drag any edge or corner resize handle to resize the box.
  - Press Esc or click outside the box to close it.
- **Language settings:**
  - Supported languages are Turkish and English; the source can be set to **Auto detect**.
  - In the translation box and result window, changing a language select saves the setting and immediately retranslates the same text.
  - On the settings page, changing languages does not retranslate; click **Save** for the change to take effect.
- **Result window:** has theme, font, and language controls. Font size, reset, dragging, resizing, Esc, and click-outside closing apply to the translation box only.
- **Fallback note:** if no API key is saved and the basic translation is shown, the note says **Basic translation. Add an API key** and opens the settings page when clicked. If a key is saved but AI translation fails and the basic fallback is shown, the note says **Basic translation (AI unavailable)**.
- **Settings page theme:** the settings page is dark by default; use the top-right theme button to cycle between Dark, Light, and Sepia.

## Privacy

- Text is sent to whichever provider is configured:
  - With a Google Gemini key, translation requests go to Google Gemini. The backup Gemini model may also be tried if the primary model fails.
  - With an NVIDIA key, translation requests go to NVIDIA NIM. If both keys are saved, Gemini is tried first and NVIDIA is used only if Gemini fails.
  - The selected text is sent to the basic Google Translate endpoint when no API key is saved or when all configured AI attempts fail.
- For web-page translations, the request includes the selected text, the page title, the hostname, and a short excerpt of nearby block text around the selection (used as context).
- For context-menu translations in the result window, no real page title, hostname, or surrounding paragraph is sent; the request uses a fixed `PDF` placeholder for the title and empty hostname and paragraph fields.
- On the free Gemini tier, Google may use content to improve its products, and human reviewers may read it. Check each provider's data-use terms; do not translate sensitive text.
- The Google Translate fallback uses an unofficial endpoint and may stop working at any time.
- API keys and the translation cache are stored locally in your browser (`chrome.storage.local`); the selected text for the result window is stored temporarily in `chrome.storage.session`. The extension does not run its own server.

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
  - In the translation box, try theme, font, font size, reset, drag, resize, Esc, click-outside, and close.
  - In the result window, try theme, font, and language settings.
  - Change source and target languages in the box and result window (automatic retranslation) and on the settings page (after **Save**).
  - Test with no key, a Gemini key only, an NVIDIA key only, and both keys, including the fallback path and the **Basic translation. Add an API key** note.
  - Check that **Reset** on the settings page removes saved keys.
  - Reload the extension and confirm settings persist.
- Include screenshots for UI changes.
- By submitting a pull request, you agree that your contribution is licensed under the project license.

## License

Prose Translate is source-available under the [PolyForm Noncommercial 1.0.0](LICENSE) license. Commercial use requires permission.
