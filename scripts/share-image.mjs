// Draws the picture that a shared link to the documentation shows (#860, D6): the first page, with
// only its mark, its title and its example. Needs the built site; the file is committed.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { BASE } from '../projects/wj-grid-docs/address.mjs';

const site = fileURLToPath(new URL('../projects/wj-grid-docs', import.meta.url));
const picture = join(site, 'public', 'share.png');
const PORT = 4329;
const page = `http://localhost:${PORT}${BASE}/`;

/** Pictures of links are 1200 × 630, and seen small: the page is drawn larger than on a screen. */
const SCALE = 1.5;
const viewport = { width: 1200 / SCALE, height: 630 / SCALE };

const ONLY_MARK_TITLE_AND_EXAMPLE = `
  .header .header > :not(.title-wrapper), .tagline, .start { display: none !important; }
  .header { border: 0 !important; background: none !important; }
  header.header { padding-inline: 1rem; }
  .home { padding-block: 0 !important; }
  .home h1 { max-width: none; font-size: 2.125rem; }
`;

/** The grid of the example takes the place of what is above it: a picture has no use for switches. */
const ONLY_GRID = `
  .page > :is(.top, .features, .line) { display: none !important; }
  .page { grid-template-rows: minmax(0, 1fr) !important; }
`;

/** The answer of the server, or undefined while there is none. */
const answer = () => fetch(page).catch(() => undefined);

async function untilServed(server) {
  const deadline = Date.now() + 30_000;
  while (!(await answer())?.ok) {
    const hasStopped = server.exitCode !== null || server.signalCode !== null;
    if (hasStopped || Date.now() > deadline) {
      throw new Error(`No answer from ${page}: see above, or build the site again.`);
    }
    await wait(200);
  }
}

async function draw() {
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({ viewport, deviceScaleFactor: SCALE, colorScheme: 'light' });
    await tab.goto(page);
    await tab.addStyleTag({ content: ONLY_MARK_TITLE_AND_EXAMPLE });
    const example = await tab.locator('iframe').first().elementHandle();
    const frame = await example.contentFrame();
    await frame.getByRole('gridcell').first().waitFor();
    await frame.addStyleTag({ content: ONLY_GRID });
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: picture });
  } finally {
    await browser.close();
  }
}

if (!existsSync(join(site, 'dist', 'index.html'))) {
  throw new Error('The site is not built: run `npm run build:docs` first.');
}

if (await answer()) {
  // The picture would be of what that server shows.
  throw new Error(`Another server answers at ${page}: stop it first.`);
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
  { cwd: site, stdio: ['ignore', 'ignore', 'inherit'] },
);
try {
  await untilServed(server);
  await draw();
  console.log(`Drawn: ${picture}`);
} finally {
  server.kill();
}
