const { createServer } = require('node:http');
const { readFile, stat } = require('node:fs/promises');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const publicRoot = path.join(projectRoot, 'public');
const port = Number(process.env.PORT) || 5173;
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
]);

function resolveRequestPath(pathname) {
  if (pathname === '/template-harness.html') return path.join(publicRoot, 'template-harness.html');
  if (!pathname.startsWith('/templates/')) return null;
  const decoded = decodeURIComponent(pathname);
  const resolved = path.resolve(publicRoot, `.${decoded}`);
  if (resolved !== publicRoot && !resolved.startsWith(publicRoot + path.sep)) return null;
  return resolved;
}

createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
    res.end('Method Not Allowed');
    return;
  }

  let filePath;
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    filePath = resolveRequestPath(url.pathname);
  } catch {
    filePath = null;
  }
  if (!filePath) {
    res.writeHead(404, { 'Cache-Control': 'no-store' });
    res.end('Not Found');
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(filePath);
    const isTemplate = filePath.startsWith(path.join(publicRoot, 'templates') + path.sep);
    const headers = {
      'Content-Type': mime.get(path.extname(filePath).toLowerCase()) || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    if (isTemplate) {
      headers['Content-Security-Policy'] =
        "sandbox allow-scripts; default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
      headers['X-Frame-Options'] = 'SAMEORIGIN';
    } else {
      headers['Content-Security-Policy'] =
        "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'";
      headers['X-Frame-Options'] = 'DENY';
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Cache-Control': 'no-store' });
    res.end('Not Found');
  }
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Template Harness: http://127.0.0.1:${port}/template-harness.html\n`);
});
