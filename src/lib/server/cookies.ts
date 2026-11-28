// SvelteKit marks cookies secure by default, which browsers drop on the plain-http home network.
export function baseCookieOptions(url: URL) {
	return {
		path: '/' as const,
		sameSite: 'lax' as const,
		httpOnly: true as const,
		secure: url.protocol === 'https:'
	};
}
