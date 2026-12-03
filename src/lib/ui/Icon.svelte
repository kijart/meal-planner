<script lang="ts" module>
	export type IconName =
		| 'week'
		| 'sessions'
		| 'freezer'
		| 'settings'
		| 'help'
		| 'swap'
		| 'pin'
		| 'prev'
		| 'next'
		| 'close'
		| 'external'
		| 'check'
		| 'info'
		| 'phone';

	const paths: Record<IconName, string> = {
		week: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 3v3M16 3v3',
		sessions: 'M5 9h14v2a7 7 0 0 1-7 7 7 7 0 0 1-7-7zM8 5v2M12 4v3M16 5v2M9 21h6',
		freezer: 'M12 3v18M5 7.5l14 9M5 16.5l14-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
		settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6',
		help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 17h.01',
		swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
		pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v8',
		prev: 'm15 5-7 7 7 7',
		next: 'm9 5 7 7-7 7',
		close: 'M6 6l12 12M18 6 6 18',
		external: 'M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4',
		check: 'M5 12.5l4.5 4.5L19 7',
		info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
		phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2'
	};
</script>

<script lang="ts">
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	<path d={paths[name]} />
</svg>
