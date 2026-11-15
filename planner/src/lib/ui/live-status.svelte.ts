import { page } from '$app/state';

// Client-only messages for in-flight actions; valid only until the next action result arrives.
export const liveStatus = $state<{ text: string; form: unknown }>({ text: '', form: null });

export function announce(text: string) {
	liveStatus.text = text;
	liveStatus.form = page.form;
}
