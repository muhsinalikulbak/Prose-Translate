// DOM elements
const apiKeyInput = document.getElementById('apiKey');
const saveAndTestButton = document.getElementById('saveAndTestButton');
const keyStatusDiv = document.getElementById('keyStatus');
const savedProvidersDiv = document.getElementById('savedProviders');
const modelSelect = document.getElementById('model');
const backupModelInput = document.getElementById('backupModel');
const nvidiaModelInput = document.getElementById('nvidiaModel');
const sourceLanguageSelect = document.getElementById('sourceLanguage');
const targetLanguageSelect = document.getElementById('targetLanguage');
const themeSelect = document.getElementById('theme');
const saveButton = document.getElementById('saveButton');
const resetButton = document.getElementById('resetButton');
const clearCacheButton = document.getElementById('clearCacheButton');
const statusDiv = document.getElementById('status');
const optionsThemeButton = document.getElementById('optionsThemeButton');

const OPTIONS_PAGE_THEMES = ['dark', 'light', 'sepia'];
const OPTIONS_THEME_LABELS = {
  dark: 'Dark',
  light: 'Light',
  sepia: 'Sepia'
};
const DEFAULT_OPTIONS_PAGE_THEME = 'dark';

let statusTimer = null;
let keyStatusTimer = null;
let currentOptionsTheme = DEFAULT_OPTIONS_PAGE_THEME;

populateLanguageSelect(sourceLanguageSelect, true);
populateLanguageSelect(targetLanguageSelect, false);
nvidiaModelInput.placeholder = DEFAULT_NVIDIA_MODEL;

// Load settings when the page is loaded
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  loadOptionsTheme();
  renderSavedProviders();
});

// Load settings
function loadSettings() {
  chrome.storage.local.get(['model', 'backupModel', 'nvidiaModel', 'sourceLanguage', 'targetLanguage', 'theme'], (data) => {
    if (data.model) {
      modelSelect.value = data.model;
    }
    if (data.backupModel) {
      backupModelInput.value = data.backupModel;
    }
    if (data.nvidiaModel) {
      nvidiaModelInput.value = data.nvidiaModel;
    }
    sourceLanguageSelect.value = getSourceLanguage(data.sourceLanguage);
    targetLanguageSelect.value = getTargetLanguage(data.targetLanguage);
    themeSelect.value = getPreferredTheme(data.theme);
  });
}

function applyOptionsTheme(theme) {
  currentOptionsTheme = OPTIONS_PAGE_THEMES.includes(theme) ? theme : DEFAULT_OPTIONS_PAGE_THEME;
  document.documentElement.dataset.theme = currentOptionsTheme;
  optionsThemeButton.textContent = 'Theme: ' + OPTIONS_THEME_LABELS[currentOptionsTheme];
}

function loadOptionsTheme() {
  chrome.storage.local.get(['optionsTheme'], (data) => {
    applyOptionsTheme(data.optionsTheme);
  });
}

optionsThemeButton.addEventListener('click', () => {
  const currentIndex = OPTIONS_PAGE_THEMES.indexOf(currentOptionsTheme);
  const nextTheme = OPTIONS_PAGE_THEMES[(currentIndex + 1) % OPTIONS_PAGE_THEMES.length];
  applyOptionsTheme(nextTheme);
  chrome.storage.local.set({ optionsTheme: currentOptionsTheme });
});

// Save settings
saveButton.addEventListener('click', () => {
  const settings = {
    model: modelSelect.value.trim() || DEFAULT_MODEL,
    backupModel: backupModelInput.value.trim() || DEFAULT_BACKUP_MODEL,
    nvidiaModel: nvidiaModelInput.value.trim(),
    sourceLanguage: getSourceLanguage(sourceLanguageSelect.value),
    targetLanguage: getTargetLanguage(targetLanguageSelect.value),
    theme: themeSelect.value
  };

  chrome.storage.local.set(settings, () => {
    if (chrome.runtime.lastError) {
      showStatus('Could not save settings: ' + chrome.runtime.lastError.message, 'error');
    } else {
      showStatus('Settings saved successfully!', 'success');
    }
  });
});

// Save and test API key
saveAndTestButton.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    showKeyStatus('Paste an API key first.', 'error');
    return;
  }

  const isNvidia = key.startsWith('nvapi-');
  const provider = isNvidia ? 'nvidia' : 'gemini';
  const storageKey = isNvidia ? 'nvidiaApiKey' : 'apiKey';
  const providerName = isNvidia ? 'NVIDIA' : 'Gemini';

  saveAndTestButton.disabled = true;
  chrome.storage.local.set({ [storageKey]: key }, () => {
    if (chrome.runtime.lastError) {
      saveAndTestButton.disabled = false;
      showKeyStatus('Could not save API key: ' + chrome.runtime.lastError.message, 'error');
      return;
    }

    apiKeyInput.value = '';
    renderSavedProviders();
    showKeyStatus(providerName + ' key detected and saved. Testing...', 'success', 0);

    testApiKey(provider)
      .then((result) => {
        saveAndTestButton.disabled = false;
        if (result.ok) {
          showKeyStatus(providerName + ': Connected successfully.', 'success');
        } else {
          showKeyStatus(providerName + ': ' + result.message, 'error');
        }
      })
      .catch((error) => {
        saveAndTestButton.disabled = false;
        showKeyStatus(providerName + ': ' + (error.message || 'Connection failed'), 'error');
      });
  });
});

// Test the saved API key with one minimal request
async function testApiKey(provider) {
  const data = await getStoredValues(['apiKey', 'nvidiaApiKey', 'model', 'nvidiaModel']);

  if (provider === 'nvidia') {
    if (!data.nvidiaApiKey) return { ok: false, message: 'API key not found.' };
    return testNvidiaKey(data.nvidiaApiKey, data.nvidiaModel);
  }

  if (!data.apiKey) return { ok: false, message: 'API key not found.' };
  return testGeminiKey(data.apiKey, data.model);
}

function getStoredValues(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, resolve);
  });
}

async function testGeminiKey(key, modelSetting) {
  const model = (modelSetting || DEFAULT_MODEL).trim() || DEFAULT_MODEL;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`, {
      method: 'GET',
      headers: {
        'x-goog-api-key': key
      }
    });
    if (response.ok) return { ok: true };
    const errorText = await response.text();
    return { ok: false, message: getApiErrorMessage(response.status, errorText) };
  } catch (error) {
    return { ok: false, message: error.message || 'Connection failed.' };
  }
}

async function testNvidiaKey(key, modelSetting) {
  const model = (modelSetting || DEFAULT_NVIDIA_MODEL).trim() || DEFAULT_NVIDIA_MODEL;

  try {
    const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: 'ping'
          }
        ],
        max_tokens: 16,
        stream: false
      })
    });
    if (response.ok) return { ok: true };
    const errorText = await response.text();
    return { ok: false, message: getApiErrorMessage(response.status, errorText) };
  } catch (error) {
    return { ok: false, message: error.message || 'Connection failed.' };
  }
}

function getApiErrorMessage(status, text) {
  let message = text;
  try {
    const parsed = JSON.parse(text);
    message = parsed?.error?.message || parsed?.message || text;
  } catch (error) {
    // Not JSON; use the response text as-is
  }
  message = String(message || '').replace(/\s+/g, ' ').trim();
  if (!message) message = `HTTP ${status}`;
  if (message.length > 240) message = message.slice(0, 240) + '…';
  return message;
}

function renderSavedProviders() {
  chrome.storage.local.get(['apiKey', 'nvidiaApiKey'], (data) => {
    savedProvidersDiv.textContent = '';

    const providers = [];
    if (data.apiKey) providers.push({ storageKey: 'apiKey', label: 'Google Gemini' });
    if (data.nvidiaApiKey) providers.push({ storageKey: 'nvidiaApiKey', label: 'NVIDIA' });

    if (providers.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'help-text';
      empty.textContent = 'No API key saved.';
      savedProvidersDiv.appendChild(empty);
      return;
    }

    providers.forEach((provider) => {
      const row = document.createElement('div');
      row.className = 'saved-provider';

      const label = document.createElement('span');
      label.textContent = provider.label + ' key saved';

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'remove-button';
      removeButton.textContent = 'Remove';
      removeButton.addEventListener('click', () => {
        removeProviderKey(provider.storageKey, provider.label);
      });

      row.appendChild(label);
      row.appendChild(removeButton);
      savedProvidersDiv.appendChild(row);
    });
  });
}

function removeProviderKey(storageKey, label) {
  chrome.storage.local.remove(storageKey, () => {
    if (chrome.runtime.lastError) {
      showKeyStatus('Could not remove ' + label + ' key: ' + chrome.runtime.lastError.message, 'error');
    } else {
      showKeyStatus(label + ' API key removed.', 'success');
      renderSavedProviders();
    }
  });
}

// Reset settings
resetButton.addEventListener('click', () => {
  apiKeyInput.value = '';
  modelSelect.value = DEFAULT_MODEL;
  backupModelInput.value = DEFAULT_BACKUP_MODEL;
  nvidiaModelInput.value = '';
  sourceLanguageSelect.value = DEFAULT_SOURCE_LANGUAGE;
  targetLanguageSelect.value = DEFAULT_TARGET_LANGUAGE;
  themeSelect.value = getPreferredTheme(undefined);

  chrome.storage.local.remove(['apiKey', 'model', 'backupModel', 'nvidiaApiKey', 'nvidiaModel', 'sourceLanguage', 'targetLanguage', 'theme', 'optionsTheme'], () => {
    if (chrome.runtime.lastError) {
      showStatus('Could not reset settings: ' + chrome.runtime.lastError.message, 'error');
    } else {
      applyOptionsTheme(DEFAULT_OPTIONS_PAGE_THEME);
      keyStatusDiv.style.display = 'none';
      renderSavedProviders();
      showStatus('Settings reset.', 'success');
    }
  });
});

// Clear cache
clearCacheButton.addEventListener('click', () => {
  chrome.storage.local.remove(['translationCache'], () => {
    if (chrome.runtime.lastError) {
      showStatus('Could not clear cache: ' + chrome.runtime.lastError.message, 'error');
    } else {
      showStatus('Cache cleared.', 'success');
    }
  });
});

// Show status message
function showStatus(message, type) {
  clearTimeout(statusTimer);
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.style.display = 'block';

  statusTimer = setTimeout(() => {
    statusDiv.style.display = 'none';
  }, 3000);
}

function showKeyStatus(message, type, duration = 5000) {
  clearTimeout(keyStatusTimer);
  keyStatusDiv.textContent = message;
  keyStatusDiv.className = `status ${type}`;
  keyStatusDiv.style.display = 'block';

  if (duration > 0) {
    keyStatusTimer = setTimeout(() => {
      keyStatusDiv.style.display = 'none';
    }, duration);
  }
}
