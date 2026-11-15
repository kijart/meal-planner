export const liveStatus = $state({ text: '' });

// Mirrors a page's status text into the layout's live region, which sits outside the inert <main>.
export function useLiveStatus(text: () => string) {
	$effect(() => {
		liveStatus.text = text();
	});
	$effect(() => () => {
		liveStatus.text = '';
	});
}
