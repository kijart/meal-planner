/** Serves _site/ for a local look at the landing page and for its tests. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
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
	const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://site').pathname));
	const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
	try {
		const body = await readFile(file);
		res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
		res.end(body);
	} catch {
		res.writeHead(404, { 'content-type': TYPES['.html'] });
		res.end(await readFile(join(ROOT, '404.html')));
	}
}).listen(PORT, () => console.log(`Landing page on http://localhost:${PORT}/`));
