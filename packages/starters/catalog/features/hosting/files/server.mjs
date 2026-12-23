// Serves the built application (`npm run build` first): files of dist/client, then the application.
// `node server.mjs`, on PORT. The Dockerfile runs it; any Node host can.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import app from './dist/server/server.js';

const FILES = fileURLToPath(new URL('./dist/client', import.meta.url));
const TYPES = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};

// The test release is open to whoever has its address, and stays out of the search engines.
const STAGE = process.env.APP_STAGE === 'staging' ? { 'x-robots-tag': 'noindex' } : {};

/** The built file at this path, or null: never one outside dist/client. */
async function fileAt(pathname) {
  let path;
  try {
    path = normalize(join(FILES, decodeURIComponent(pathname)));
  } catch {
    return null;
  }
  if (!path.startsWith(FILES + sep) || path.includes('\0')) return null;
  const found = await stat(path).catch(() => null);
  return found?.isFile() ? { path, size: found.size } : null;
}

async function answer(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const reading = req.method === 'GET' || req.method === 'HEAD';
  const file = reading ? await fileAt(url.pathname) : null;
  if (file) {
    res.writeHead(200, {
      ...STAGE,
      'content-type': TYPES[extname(file.path)] ?? 'application/octet-stream',
      'content-length': file.size,
      // Names under /assets/ change with their content.
      'cache-control': url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=0, must-revalidate',
    });
    if (req.method === 'HEAD') return res.end();
    return pipeline(createReadStream(file.path), res);
  }
  const origin = `${req.headers['x-forwarded-proto'] ?? 'http'}://${req.headers.host ?? 'localhost'}`;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    for (const one of [value].flat()) if (one !== undefined) headers.append(name, one);
  const response = await app.fetch(
    new Request(new URL(req.url ?? '/', origin), {
      method: req.method,
      headers,
      ...(reading ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
    }),
  );
  const out = { ...Object.fromEntries(response.headers), ...STAGE };
  const cookies = response.headers.getSetCookie();
  res.writeHead(response.status, cookies.length ? { ...out, 'set-cookie': cookies } : out);
  if (!response.body || req.method === 'HEAD') return res.end();
  await pipeline(Readable.fromWeb(response.body), res);
}

const server = createServer((req, res) => {
  answer(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
server.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
process.on('SIGTERM', () => server.close(() => process.exit(0)));
