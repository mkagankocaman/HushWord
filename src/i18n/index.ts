import type { Language } from '../types';
import { gameState } from '../state/gameState';
import { getSavedLanguage } from '../state/storage';
import { TRANSLATIONS, isDefaultTeamName, type TranslationDict, type TranslationKey } from './translations';

export { TRANSLATIONS, isDefaultTeamName };
export type { TranslationDict, TranslationKey };

export function detectInitialLanguage(): Language {
  const saved = getSavedLanguage();
  if (saved) return saved;
  const browserLang = (
    (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage)) ||
    'en'
  ).toLowerCase();
  return browserLang.startsWith('tr') ? 'tr' : 'en';
}

export function t<K extends TranslationKey>(
  key: K,
  ...args: TranslationDict[K] extends (...params: infer P) => string ? P : []
): string;
export function t(key: TranslationKey, ...args: unknown[]): string;
export function t(key: TranslationKey, ...args: unknown[]): string {
  const lang: Language = gameState.currentLanguage || 'en';
  const dict = TRANSLATIONS[lang] ?? TRANSLATIONS.en;
  const entry = dict[key] ?? TRANSLATIONS.en[key];
  if (typeof entry === 'function') {
    return (entry as (...params: unknown[]) => string)(...args);
  }
  return typeof entry === 'string' ? entry : String(key);
}
