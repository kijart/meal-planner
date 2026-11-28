export type ToastKind = 'ok' | 'info';
export interface ToastMessage {
	text: string;
	kind: ToastKind;
}

// Outcomes of client-side actions; the layout shows form results itself.
export const clientToast = $state<{ current: ToastMessage | null }>({ current: null });

export function showToast(text: string, kind: ToastKind = 'ok') {
	clientToast.current = { text, kind };
}
