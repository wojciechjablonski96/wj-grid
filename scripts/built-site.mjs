// Serves the built documentation, for the scripts that take pictures of it.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { BASE } from '../projects/wj-grid-docs/address.mjs';

/** The folder of the documentation. */
export const DOCS = fileURLToPath(new URL('../projects/wj-grid-docs', import.meta.url));

const PORT = 4329;
const ADDRESS = `http://localhost:${PORT}${BASE}/`;

/** The answer of the server, or undefined while there is none. */
const answer = () => fetch(ADDRESS).catch(() => undefined);

async function untilServed(server) {
  const deadline = Date.now() + 30_000;
  while (!(await answer())?.ok) {
    const hasStopped = server.exitCode !== null || server.signalCode !== null;
    if (hasStopped || Date.now() > deadline) {
      throw new Error(`No answer from ${ADDRESS}: see above, or build the site again.`);
    }
    await wait(200);
  }
}

/** Serves the site while `use` runs, which gets the address of its first page. */
export async function withBuiltSite(use) {
  if (!existsSync(join(DOCS, 'dist', 'index.html'))) {
    throw new Error('The site is not built: run `npm run build:docs` first.');
  }
  if (await answer()) {
    // The pictures would be of what that server shows.
    throw new Error(`Another server answers at ${ADDRESS}: stop it first.`);
  }

  const server = spawn(
    process.execPath,
    [
      '--env-file=astro.env',
      'node_modules/astro/bin/astro.mjs',
      'preview',
      '--ignore-lock',
      '--port',
      `${PORT}`,
    ],
    { cwd: DOCS, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  try {
    await untilServed(server);
    await use(ADDRESS);
  } finally {
    server.kill();
  }
}
