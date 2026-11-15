// Client-only message for the action in flight; cleared by `createPending` when it ends.
export const liveStatus = $state({ text: '' });

export function announce(text: string) {
	liveStatus.text = text;
}
