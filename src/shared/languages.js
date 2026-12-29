const LANGUAGES = [
  { id: 'Turkish', code: 'tr', label: 'Türkçe', aliases: ['turkce', 'turkish'] },
  { id: 'English', code: 'en', label: 'English', aliases: ['ingilizce', 'english'] }
];

const DEFAULT_TARGET_LANGUAGE = 'Turkish';
const DEFAULT_SOURCE_LANGUAGE = 'auto';

function normalizeLanguageKey(value) {
  return value.toString().toLowerCase()
    .replace(/\u0131/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function findLanguage(value) {
  if (!value) return null;
  const key = normalizeLanguageKey(value);
  return LANGUAGES.find((language) =>
    normalizeLanguageKey(language.id) === key ||
    language.aliases.some((alias) => normalizeLanguageKey(alias) === key)
  ) || null;
}

function getTargetLanguage(value) {
  const language = findLanguage(value);
  return language ? language.id : DEFAULT_TARGET_LANGUAGE;
}

function getSourceLanguage(value) {
  if (value === 'auto') return 'auto';
  const language = findLanguage(value);
  return language ? language.id : DEFAULT_SOURCE_LANGUAGE;
}

function populateLanguageSelect(select, includeAuto) {
  select.textContent = '';
  if (includeAuto) {
    const autoOption = document.createElement('option');
    autoOption.value = DEFAULT_SOURCE_LANGUAGE;
    autoOption.textContent = 'Auto detect';
    select.appendChild(autoOption);
  }
  for (const language of LANGUAGES) {
    const option = document.createElement('option');
    option.value = language.id;
    option.textContent = language.label;
    select.appendChild(option);
  }
}
