// DOM elements
const apiKeyInput = document.getElementById('apiKey');
const modelSelect = document.getElementById('model');
const backupModelInput = document.getElementById('backupModel');
const nvidiaApiKeyInput = document.getElementById('nvidiaApiKey');
const nvidiaModelInput = document.getElementById('nvidiaModel');
const targetLanguageInput = document.getElementById('targetLanguage');
const themeSelect = document.getElementById('theme');
const saveButton = document.getElementById('saveButton');
const resetButton = document.getElementById('resetButton');
const clearCacheButton = document.getElementById('clearCacheButton');
const statusDiv = document.getElementById('status');

// Load settings when the page is loaded
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
});

function getPreferredTheme(theme) {
  if (theme === 'sepia' || theme === 'pink' || theme === 'slate' || theme === 'night' || theme === 'dark') return theme;
  if (theme === 'light') return 'sepia';
  return 'dark';
}

// Load settings
function loadSettings() {
  chrome.storage.local.get(['apiKey', 'model', 'backupModel', 'nvidiaApiKey', 'nvidiaModel', 'targetLanguage', 'theme'], (data) => {
    if (data.apiKey) {
      apiKeyInput.value = data.apiKey;
    }
    if (data.model) {
      modelSelect.value = data.model;
    }
    if (data.backupModel) {
      backupModelInput.value = data.backupModel;
    }
    if (data.nvidiaApiKey) {
      nvidiaApiKeyInput.value = data.nvidiaApiKey;
    }
    if (data.nvidiaModel) {
      nvidiaModelInput.value = data.nvidiaModel;
    }
    if (data.targetLanguage) {
      targetLanguageInput.value = data.targetLanguage;
    }
    themeSelect.value = getPreferredTheme(data.theme);
  });
}

// Save settings
saveButton.addEventListener('click', () => {
  const settings = {
    apiKey: apiKeyInput.value.trim(),
    model: modelSelect.value.trim() || 'gemini-3.8-flash',
    backupModel: backupModelInput.value.trim() || 'gemini-3.5-flash-lite',
    nvidiaApiKey: nvidiaApiKeyInput.value.trim(),
    nvidiaModel: nvidiaModelInput.value.trim(),
    targetLanguage: targetLanguageInput.value.trim() || 'Turkish',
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

// Reset settings
resetButton.addEventListener('click', () => {
  apiKeyInput.value = '';
  modelSelect.value = 'gemini-3.8-flash';
  backupModelInput.value = 'gemini-3.5-flash-lite';
  nvidiaApiKeyInput.value = '';
  nvidiaModelInput.value = '';
  targetLanguageInput.value = 'Turkish';
  themeSelect.value = getPreferredTheme(undefined);

  chrome.storage.local.remove(['apiKey', 'model', 'backupModel', 'nvidiaApiKey', 'nvidiaModel', 'targetLanguage', 'theme'], () => {
    if (chrome.runtime.lastError) {
      showStatus('Could not reset settings: ' + chrome.runtime.lastError.message, 'error');
    } else {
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
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.style.display = 'block';

  setTimeout(() => {
    statusDiv.style.display = 'none';
  }, 3000);
}
