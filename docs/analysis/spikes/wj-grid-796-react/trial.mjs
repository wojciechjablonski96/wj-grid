/**
 * Builds the page with esbuild, `@angular/core` replaced by `angular-core.ts`, and tries it in
 * Chromium. Run from the root of the repository, after `npm ci`:
 *
 *   npm install --prefix <folder> react@19 react-dom@19
 *   node docs/analysis/spikes/wj-grid-796-react/trial.mjs <folder>/node_modules
 */
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const reactModules = process.argv[2];

const buildOf = (entry, options = {}) =>
  build({
    entryPoints: [here(entry)],
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    minify: true,
    jsx: 'automatic',
    alias: { '@angular/core': here('./angular-core.ts') },
    nodePaths: [reactModules],
    define: { 'process.env.NODE_ENV': '"production"' },
    ...options,
  });
const bundle = async (entry, options) => (await buildOf(entry, options)).outputFiles[0].text;

const kB = (text) => `${(gzipSync(text).length / 1024).toFixed(1)} kB`;
const built = await buildOf('./wj-grid.tsx', { external: ['react', 'react/jsx-runtime'] });
const alone = built.outputFiles[0].text;
const [{ inputs }] = Object.values(built.metafile.outputs);
const ofLibrary = Object.keys(inputs).filter((file) => file.startsWith('projects/wj-grid/src/'));
const lines = ofLibrary.reduce(
  (sum, file) => sum + readFileSync(file, 'utf8').split('\n').length,
  0,
);
console.log(`files of the library in use, unchanged: ${ofLibrary.length}, ${lines} lines`);
console.log(`grid without React, minified and compressed: ${kB(alone)}`);
console.log(`names of Angular in it: ${alone.includes('@angular')}`);

const css = `
  body { margin: 8px; font: 14px sans-serif }
  wj-grid { display: block; height: 400px; overflow: auto; border: 1px solid; scroll-padding-top: 32px }
  .row { display: flex; height: 32px; box-sizing: border-box; min-width: 100% }
  .header { position: sticky; top: 0; z-index: 1; background: white }
  .body { position: relative } .body .row { position: absolute; inset-inline: 0 }
  .row > * { overflow: hidden; box-sizing: border-box; padding: 4px }
  .hidden { position: absolute; clip-path: inset(50%) }
`;
/** `development` runs effects twice (StrictMode); `production` is what the measures use. */
async function open(browser, mode) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const script = await bundle('./page.tsx', {
    minify: mode === 'production',
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
  });
  await page.setContent(`<style>${css}</style><div id="root"></div>`);
  await page.addScriptTag({ content: script, type: 'module' });
  await page.waitForSelector('[role=gridcell]');
  return { page, problems };
}

const focused = (page) =>
  page.evaluate(() => {
    const { dataset, textContent, tagName } = document.activeElement;
    return dataset.row === undefined
      ? `${tagName} ${textContent}`
      : `${dataset.row},${dataset.col} ${textContent}`;
  });

let failed = 0;
function expect(what, found, wanted) {
  const ok = JSON.stringify(found) === JSON.stringify(wanted);
  failed += ok ? 0 : 1;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(found)}${ok ? '' : `, wanted ${JSON.stringify(wanted)}`}`,
  );
}

async function tryKeyboard(page) {
  const press = async (...keys) => {
    for (const key of keys) {
      await page.keyboard.press(key);
    }
  };
  const stops = () => page.locator('wj-grid [tabindex="0"]').count();
  const status = () => page.locator('[role=status]').textContent();

  await page.locator('#before').focus();
  await press('Tab');
  expect('Tab enters on the first row', await focused(page), '1,0 Person 0');
  expect('one Tab stop', await stops(), 1);
  await press('ArrowUp', 'ArrowRight', 'ArrowRight', 'Enter');
  expect('Enter sorts', await focused(page), '0,2 Age ↑');
  expect('said', await status(), 'Sorted by Age, ascending');
  await press('ArrowLeft', 'Shift+Enter');
  expect(
    'Shift+Enter adds a key',
    await page.evaluate(() => globalThis.page.sorts.at(-1).length),
    2,
  );

  await press('ArrowDown', 'Control+End');
  expect('Ctrl+End goes to the last of 10,000', (await focused(page)).split(',')[0], '10000');
  expect('few rows are drawn', (await page.locator('.body .row').count()) < 30, true);
  await press('PageUp');
  expect('PageUp', (await focused(page)).split(',')[0], '9990');
  await page.locator('wj-grid').evaluate((grid) => (grid.scrollTop = 0));
  await page.waitForTimeout(100);
  expect('focus stays on a row that is scrolled away', (await focused(page)).split(',')[0], '9990');
  await press('ArrowDown');
  expect('and the keys go on from it', (await focused(page)).split(',')[0], '9991');

  await press('Control+Home', 'ArrowDown', 'End', 'Enter');
  expect('Enter goes into a cell', await focused(page), 'BUTTON Call');
  await press('Tab');
  expect('Tab goes round in it', await focused(page), 'BUTTON Write');
  await press('Escape');
  expect('Escape goes back to the cell', await focused(page), '1,3 CallWrite');
  expect(
    'one Tab stop, buttons parked',
    (await page.locator('wj-grid button[tabindex="-1"]').count()) > 0,
    true,
  );

  await press('Home', 'ArrowDown', 'ArrowDown');
  const before = (await focused(page)).split(' ').slice(1).join(' ');
  await page.evaluate(() => globalThis.page.setRows((rows) => [...rows].reverse()));
  await page.waitForTimeout(50);
  expect(
    'new rows: focus follows its row',
    (await focused(page)).split(' ').slice(1).join(' '),
    before,
  );
  const at = Number((await focused(page)).split(',')[0]);
  await page.evaluate(
    (name) => globalThis.page.setRows((rows) => rows.filter((row) => row.name !== name)),
    before,
  );
  await page.waitForTimeout(50);
  expect('the row goes: focus stays at its place', Number((await focused(page)).split(',')[0]), at);

  await page.evaluate(() => (globalThis.page.accepts = false));
  const header = page.locator('[role=columnheader]').first();
  await header.click();
  await page.waitForTimeout(50);
  expect(
    'an app that says no to a sort keeps its own',
    await header.getAttribute('aria-sort'),
    null,
  );
  expect('though it was already said', await status(), 'Sorted by Name, ascending');
  await page.evaluate(() => (globalThis.page.accepts = true));
  await header.click();
  expect('and then says yes', await header.getAttribute('aria-sort'), 'ascending');
  await press('Tab');
  expect('Tab leaves the grid', await focused(page), 'BUTTON After');
}

async function measure(page) {
  await page.locator('[role=columnheader]').first().focus();
  const drawnBy = async (act) => {
    await page.evaluate(() => (globalThis.page.drawn.rows = 0));
    await act();
    return page.evaluate(() => globalThis.page.drawn.rows);
  };
  await page.keyboard.press('ArrowDown');
  const move = await drawnBy(() => page.keyboard.press('ArrowDown'));
  console.log(`rows drawn by a move of the focus: ${move}`);
  const scroll = await page.locator('wj-grid').evaluate(async (grid) => {
    const frames = [];
    let last = performance.now();
    for (let frame = 0; frame < 240; frame++) {
      grid.scrollTop += 50;
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      last = now;
    }
    frames.sort((a, b) => a - b);
    return { median: frames[120], p95: frames[228], worst: frames[239] };
  });
  console.log('ms per frame while scrolling 50 px a frame:', scroll);
}

const browser = await chromium.launch();
for (const mode of ['development', 'production']) {
  console.log(`\n${mode}`);
  const { page, problems } = await open(browser, mode);
  await tryKeyboard(page);
  if (mode === 'production') {
    await measure(page);
  }
  expect('errors on the page', problems, []);
}
await browser.close();
process.exitCode = failed > 0 ? 1 : 0;
