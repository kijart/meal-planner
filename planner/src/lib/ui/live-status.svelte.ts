// Client-only message for the action in flight; cleared by `createPending` when it ends.
export const liveStatus = $state({ text: '' });

export function announce(text: string) {
	liveStatus.text = text;
}

let clearTimer: ReturnType<typeof setTimeout> | undefined;

/** Announces the outcome of an action, then clears it so later form messages show again. */
export function notify(text: string) {
	liveStatus.text = text;
	clearTimeout(clearTimer);
	clearTimer = setTimeout(() => {
		if (liveStatus.text === text) liveStatus.text = '';
	}, 5000);
}
