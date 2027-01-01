// Takes the pictures of the README from the examples of the built site, light and dark (#948, D11).
// Needs the built site; the files are committed.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { withBuiltSite } from './built-site.mjs';

const ASSETS = fileURLToPath(new URL('../assets', import.meta.url));

/** In px: the height of the window, in which `full-grid` has the height it has on the first page. */
const WINDOW_HEIGHT = 752;
/** In px: the edge that the page of an example has, less the line around a grid. */
const EDGE = 7;

/** Takes the pointer off the grid, where a row or a cell under it looks different. */
const leave = (page) => page.mouse.move(0, 0);

/** Marks the cells from one corner to the other. */
async function mark(page, from, to) {
  await from.click();
  await to.click({ modifiers: ['Shift'] });
  await leave(page);
}

/** Lifts a row by its handle and holds it a little above the place of another. */
async function hold(page, row, above) {
  const handle = await page.getByRole('button', { name: `Move ${row}` }).boundingBox();
  const place = await page.getByRole('row', { name: above }).boundingBox();
  const x = handle.x + handle.width / 2;
  await page.mouse.move(x, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, place.y, { steps: 10 });
  await page.locator('.wj-grid-lifted', { hasText: row }).waitFor();
}

const revenueOf = (page, product) =>
  page
    .getByRole('row', { name: `Select ${product}` })
    .getByRole('gridcell')
    .last();

const hoursOf = (page, person, day) =>
  page.getByRole('row', { name: person }).getByRole('gridcell').nth(day);

/**
 * `width` is that of the window, in px. A picture is as high as its example, or as `height`.
 * `prepare` finds things by their role and name, and waits for what the picture has to show, so it
 * fails when the example changes.
 */
const PICTURES = [
  {
    name: 'full-grid',
    example: 'full-grid',
    width: 960,
    prepare: async (page) => {
      await page.getByRole('checkbox', { name: 'Select Two-person tent' }).click();
      await page.getByRole('checkbox', { name: 'Select Snowshoes' }).click();
      await leave(page);
      await page.getByText('2 rows selected').waitFor();
    },
  },
  {
    name: 'chart',
    example: 'full-grid',
    width: 960,
    prepare: async (page) => {
      await page.getByRole('switch', { name: 'Chart' }).check();
      // Folded, it leaves the grid the height of every marked row.
      await page.getByText('Features', { exact: true }).click();
      await mark(page, revenueOf(page, 'Trail boots'), revenueOf(page, 'Snowshoes'));
      // The chart is drawn a moment after the last cell is marked.
      const drawn = 'Revenue. 4 places, from Trail boots to Snowshoes';
      await page.getByRole('img', { name: drawn }).waitFor();
    },
  },
  { name: 'pivot', example: 'pivot', width: 656 },
  { name: 'filter', example: 'filter', width: 656 },
  { name: 'side-panel', example: 'side-panel', width: 776, height: 430 },
  { name: 'cell-templates', example: 'cell-templates', width: 656, height: 376 },
  {
    name: 'select-cells',
    example: 'select-cells',
    width: 656,
    prepare: async (page) => {
      // From Tuesday to Thursday.
      await mark(page, hoursOf(page, 'Bruno Keller', 1), hoursOf(page, 'Dario Fontana', 3));
      await page.getByText('Hours in the marked cells: 56').waitFor();
    },
  },
  {
    name: 'drag',
    example: 'move-rows',
    width: 656,
    prepare: (page) => hold(page, 'Count the till', 'Fill the shelves'),
  },
];

async function take(browser, address, { name, example, width, height, prepare }, colorScheme) {
  const page = await browser.newPage({
    viewport: { width, height: WINDOW_HEIGHT },
    deviceScaleFactor: 2,
    colorScheme,
    locale: 'en-US',
    // What moves is at its place at once.
    reducedMotion: 'reduce',
  });
  await page.goto(`${address}examples/index.html#/${example}`);
  await page.getByRole('gridcell').first().waitFor();
  // The README has a background of its own, which shows between the parts.
  await page.addStyleTag({ content: 'body { background: none !important; }' });
  await prepare?.(page);
  const box = await page.locator('body').boundingBox();
  const file = join(ASSETS, `${name}-${colorScheme}.png`);
  await page.screenshot({
    path: file,
    clip: {
      x: EDGE,
      y: EDGE,
      width: box.width - 2 * EDGE,
      height: height ?? box.height - 2 * EDGE,
    },
    omitBackground: true,
    animations: 'disabled',
  });
  await page.close();
  console.log(`Taken: ${file}`);
}

await withBuiltSite(async (address) => {
  const browser = await chromium.launch();
  try {
    for (const picture of PICTURES) {
      await take(browser, address, picture, 'light');
      await take(browser, address, picture, 'dark');
    }
  } finally {
    await browser.close();
  }
});
