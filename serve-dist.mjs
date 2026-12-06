/*
 * A tiny static file server for the built site.
 * ---------------------------------------------
 *   node serve-dist.mjs            serve dist/ on http://127.0.0.1:4173
 *   PORT=5000 node serve-dist.mjs  choose the port
 *
 * Why it exists: the built site is a single-page app: addresses such as /p/12 and /login
 * are drawn by the app itself. A plain
 * file server asked for /p/12 would hand back "not found" instead. This one
 * falls back to the front page's HTML for any address that looks like a page,
 * which is how a single-page site is normally served, so every address shows
 * the site instead of an error.
 *
 * It reads files only; nothing is written and no request is made outwards.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), 'dist');
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
};

if (!existsSync(join(root, 'index.html'))) {
  console.error(`No built site in ${root}. Run "node build-frontend.mjs" first.`);
  process.exit(1);
}

const send = (response, status, headers, body) => {
  response.writeHead(status, headers);
  if (body === undefined) response.end();
  else if (typeof body === 'string') response.end(body);
  else body.pipe(response);
};

createServer((request, response) => {
  const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
  // Keep the request inside dist/: strip any climbing segments.
  const safe = normalize(path).replace(/^(\.\.[/\\])+/, '').replace(/^\/+/, '');
  const file = join(root, safe);
  const inside = file.startsWith(root);

  if (inside && existsSync(file) && statSync(file).isFile()) {
    send(response, 200, { 'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' }, createReadStream(file));
    return;
  }

  // A folder with its own index, then the front page for anything else that a
  // browser would treat as a page rather than a missing file.
  for (const candidate of [join(file, 'index.html')]) {
    if (inside && existsSync(candidate)) {
      send(response, 200, { 'content-type': types['.html'], 'cache-control': 'no-store' }, createReadStream(candidate));
      return;
    }
  }

  if (!extname(safe)) {
    send(response, 200, { 'content-type': types['.html'], 'cache-control': 'no-store' }, createReadStream(join(root, 'index.html')));
    return;
  }

  send(response, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Not found');
}).listen(port, host, () => {
  console.log(`Serving ${root} at http://${host}:${port}`);
});
