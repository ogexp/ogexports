export type SupportChatLanguage = 'English' | 'Urdu' | 'Arabic';

export const supportChatLanguages: SupportChatLanguage[] = ['English', 'Urdu', 'Arabic'];

const languageCodes: Record<SupportChatLanguage, string> = {
  English: 'en',
  Urdu: 'ur',
  Arabic: 'ar',
};

type MessageRecord = Record<string, unknown>;

function asRecord(value: unknown): MessageRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as MessageRecord
    : {};
}

function firstText(row: MessageRecord, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function supportMessagePresentation(message: MessageRecord, language: SupportChatLanguage) {
  const code = languageCodes[language];
  const translations = asRecord(message.translations ?? message.translation);
  const languageTranslation = asRecord(translations[code]);
  const original = firstText(message, ['original_message', 'original_body', 'original_text', 'message', 'body', 'content']);
  const translated = firstText(translations, [code, language, `translated_${code}`])
    || firstText(languageTranslation, ['text', 'body', 'message'])
    || firstText(message, ['translated_message', 'translated_text', 'translated_body', `translated_${code}`, 'translation']);
  return {
    body: translated || original,
    original: translated && original && translated !== original ? original : '',
  };
}
