// Draws the picture that a shared link to the documentation shows (#860, D6): the first page, with
// only its mark, its title and its example. Needs the built site; the file is committed.
import { join } from 'node:path';

import { chromium } from 'playwright';

import { DOCS, withBuiltSite } from './built-site.mjs';

const picture = join(DOCS, 'public', 'share.png');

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

async function draw(address) {
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage({ viewport, deviceScaleFactor: SCALE, colorScheme: 'light' });
    await tab.goto(address);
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

await withBuiltSite(draw);
console.log(`Drawn: ${picture}`);
