import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../website/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/config.json' && process.env.MARKETPLACE_PREVIEW_CATALOG_URL) {
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        catalogUrl: '/api/template-marketplace',
        repository: 'https://github.com/PikaNova/Novora-Themes',
      }),
    );
    return;
  }
  if (
    process.env.MARKETPLACE_PREVIEW_CATALOG_URL &&
    (pathname === '/api/template-marketplace' || pathname.startsWith('/template-packages/'))
  ) {
    try {
      const upstream = new URL(req.url, process.env.MARKETPLACE_PREVIEW_CATALOG_URL);
      const response = await fetch(upstream);
      res.writeHead(response.status, {
        'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
      });
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(502).end('preview upstream unavailable');
    }
    return;
  }
  const file = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(Number(process.env.PORT || 5190), '127.0.0.1', () =>
  console.log(`Marketplace website: http://127.0.0.1:${process.env.PORT || 5190}`),
);
