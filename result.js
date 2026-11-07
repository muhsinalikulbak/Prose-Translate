let currentTranslationId = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.session.get(['selectedText'], (data) => {
    if (!data.selectedText) {
      showError('Metin bulunamadı.');
      return;
    }

    currentTranslationId = Date.now() + Math.random();

    const message = {
      type: 'translate',
      text: data.selectedText,
      context: {
        title: 'PDF',
        hostname: '',
        paragraph: ''
      },
      translationId: currentTranslationId
    };

    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        showError('Hata: ' + chrome.runtime.lastError.message);
      }
    });
  });
});

// Streaming yanıtı al
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translationChunk') {
    // Sadece aktif çeviri ID'si ile eşleşen chunk'ları işle
    if (message.translationId && currentTranslationId && message.translationId !== currentTranslationId) {
      return;
    }

    const content = document.getElementById('content');

    if (message.isFirst) {
      content.textContent = '';
      content.className = 'translation-content';
    }

    content.textContent += message.chunk;
  }
});

// Hata göster
function showError(message) {
  const content = document.getElementById('content');
  content.textContent = message;
  content.className = 'translation-content error';
}
