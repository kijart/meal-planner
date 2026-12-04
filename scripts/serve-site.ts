/** Serves _site/ for a local look at the landing page and for its tests. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = '_site';
const PORT = Number(process.env.SITE_PORT ?? 4180);
const TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.webp': 'image/webp',
	'.xml': 'application/xml',
	'.txt': 'text/plain; charset=utf-8'
};

createServer(async (req, res) => {
	let path: string;
	try {
		path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://site').pathname));
	} catch {
		res.writeHead(400).end();
		return;
	}
	const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
	// As GitHub Pages does: a folder without its trailing slash redirects to it.
	if (
		!path.endsWith('/') &&
		(await stat(file).then(
			(s) => s.isDirectory(),
			() => false
		))
	) {
		res.writeHead(301, { location: `${path}/` }).end();
		return;
	}
	try {
		const body = await readFile(file);
		res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
		res.end(body);
	} catch {
		const notFound = await readFile(join(ROOT, '404.html')).catch(() => 'Not found');
		res.writeHead(404, { 'content-type': TYPES['.html'] });
		res.end(notFound);
	}
}).listen(PORT, () => console.log(`Landing page on http://localhost:${PORT}/`));
