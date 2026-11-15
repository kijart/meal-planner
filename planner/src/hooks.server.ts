import type { Handle } from '@sveltejs/kit/hooks';

const LEGACY_PATHS: Record<string, string> = {
	'/semana': '/week',
	'/sesiones': '/sessions',
	'/congelador': '/freezer',
	'/ajustes': '/settings',
	'/ajustes/export': '/settings/export',
	'/ayuda': '/help'
};

export const handle: Handle = ({ event, resolve }) => {
	const target = LEGACY_PATHS[event.url.pathname];
	if (!target) return resolve(event);
	const params = new URLSearchParams(event.url.searchParams);
	const week = params.get('semana');
	if (week !== null) {
		params.delete('semana');
		params.set('week', week);
	}
	const query = params.toString();
	return new Response(null, {
		status: 301,
		headers: { location: query ? `${target}?${query}` : target }
	});
};
