import { getContext, setContext } from 'svelte';
import type { Language } from '../core/types';
import { en } from './en';
import { es, type Messages } from './es';

export type { Messages };

const DICTIONARIES: Record<Language, Messages> = { en, es };
const LOCALES: Record<Language, string> = { en: 'en-GB', es: 'es-ES' };

export const messagesFor = (language: Language): Messages => DICTIONARIES[language];
export const localeOf = (language: Language): string => LOCALES[language];

export interface I18n {
	readonly language: Language;
	readonly locale: string;
	readonly m: Messages;
}

const KEY = Symbol('i18n');

/** Called once by the root layout; `get` follows the household language as page data changes. */
export function setI18n(get: () => Language): void {
	setContext<I18n>(KEY, {
		get language() {
			return get();
		},
		get locale() {
			return localeOf(get());
		},
		get m() {
			return messagesFor(get());
		}
	});
}

export const i18n = (): I18n => getContext<I18n>(KEY);
