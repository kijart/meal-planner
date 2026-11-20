import { getContext, setContext } from 'svelte';
import type { Language } from '../core/types';
import { labelsFor, type Labels } from '../ui/labels';
import { localeOf, messagesFor, type Messages } from './index';

export interface I18n {
	readonly language: Language;
	readonly locale: string;
	readonly m: Messages;
	readonly l: Labels;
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
		},
		get l() {
			return labelsFor(get());
		}
	});
}

export const i18n = (): I18n => getContext<I18n>(KEY);
