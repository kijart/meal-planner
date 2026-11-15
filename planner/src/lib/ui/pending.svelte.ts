import type { ActionResult, SubmitFunction } from '$app/forms';
import { tick } from 'svelte';
import { announce, liveStatus } from './live-status.svelte.ts';
import { pageBusy } from './page-busy.svelte.ts';

interface Options {
	blockPage?: boolean;
	/** Live-region text while the action runs. */
	status?: string;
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
		if (status) announce(status);
		if (blockPage) pageBusy.active = true;
		return async ({ result, update }) => {
			try {
				await update();
			} finally {
				if (status && liveStatus.text === status) liveStatus.text = '';
				active = false;
				if (blockPage) pageBusy.active = false;
			}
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
