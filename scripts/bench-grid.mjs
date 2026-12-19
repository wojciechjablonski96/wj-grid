// The wj-grid benchmark driver (#271, docs/designs/wj-grid-271-performance-benchmark.md § 5).
// It serves the production build of the bench app (`npm run build:bench`, dist/wj-grid-bench)
// from a local static server. `--serve` keeps the server up for a manual run in any browser
// (`npm run bench:grid:serve`); the measured run in Chromium comes in #271 PR 2.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist/wj-grid-bench/browser/', import.meta.url));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

/** The file under ROOT that a request path names, or undefined when it names none. */
async function fileFor(url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return undefined;
  }
  const file = resolve(ROOT, `.${path === '/' ? '/index.html' : path}`);
  // ROOT ends with a separator, so a sibling folder such as browser-old does not match.
  if (!file.startsWith(ROOT)) {
    return undefined;
  }
  if (await isFile(file)) {
    return file;
  }
  // An app route (no extension) falls back to the page; a missing asset does not.
  return extname(file) === '' ? join(ROOT, 'index.html') : undefined;
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

/** Starts the static server on a free local port and resolves to it and its address. */
export function startServer() {
  const server = createServer(async (request, response) => {
    const file = await fileFor(request.url ?? '/');
    if (!file) {
      response.writeHead(404).end('Not found');
      return;
    }
    const type = MIME_TYPES[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'Content-Type': type });
    createReadStream(file).pipe(response);
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      done({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

if (process.argv.includes('--serve')) {
  if (!(await isFile(join(ROOT, 'index.html')))) {
    console.error('wj-grid-bench: no build found; run `npm run build:bench` first.');
    process.exit(1);
  }
  const { url } = await startServer();
  console.log(`wj-grid-bench: ${url} (Ctrl+C to stop)`);
} else {
  console.error('Usage: node scripts/bench-grid.mjs --serve');
  process.exit(1);
}
