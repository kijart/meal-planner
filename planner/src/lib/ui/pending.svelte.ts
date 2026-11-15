import type { ActionResult, SubmitFunction } from '$app/forms';
import { tick } from 'svelte';
import { pageBusy } from './page-busy.svelte.ts';

interface Options {
	blockPage?: boolean;
	after?: (result: ActionResult) => void | Promise<void>;
}

export function createPending({ blockPage = false, after }: Options = {}) {
	let active = $state(false);

	const submit: SubmitFunction = ({ cancel }) => {
		if (active) return cancel();
		active = true;
		if (blockPage) pageBusy.active = true;
		return async ({ result, update }) => {
			try {
				await update();
			} finally {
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
