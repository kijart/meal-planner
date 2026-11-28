import type { ActionResult, SubmitFunction } from '$app/forms';
import { tick } from 'svelte';
import { announce, liveStatus } from './live-status.svelte.ts';
import { pageBusy } from './page-busy.svelte.ts';

interface Options {
	blockPage?: boolean;
	/** Live-region text while the action runs. */
	status?: string | (() => string);
	after?: (result: ActionResult) => void | Promise<void>;
}

export function createPending({ blockPage = false, status, after }: Options = {}) {
	let active = $state(false);

	const submit: SubmitFunction = ({ cancel }) => {
		if (active) {
			cancel();
			return;
		}
		active = true;
		const text = typeof status === 'function' ? status() : status;
		if (text) announce(text);
		if (blockPage) pageBusy.active = true;
		const from = location.href;
		return async ({ result, update }) => {
			// Left the page meanwhile: its result must not land on the one now shown.
			const left = location.href !== from;
			try {
				if (!left) await update();
			} finally {
				if (text && liveStatus.text === text) liveStatus.text = '';
				active = false;
				if (blockPage) pageBusy.active = false;
			}
			if (left) return;
			// The page is inert while busy: let it settle so `after` can move focus.
			await tick();
			await after?.(result);
		};
	};

	return {
		get active() {
			return active;
		},
		submit
	};
}
