import type { Language } from '../core/types';
import { en } from './en';
import { es, type Messages } from './es';

export type { Messages };

const DICTIONARIES: Record<Language, Messages> = { en, es };
const LOCALES: Record<Language, string> = { en: 'en-GB', es: 'es-ES' };

export const messagesFor = (language: Language): Messages => DICTIONARIES[language];
export const localeOf = (language: Language): string => LOCALES[language];
