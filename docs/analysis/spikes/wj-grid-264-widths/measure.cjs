// Measures the #264 harness on two dev servers: column geometry and drag p95.
// Usage: serve develop (with the harness commit cherry-picked) on 4201 and the branch on 4200,
// then: node measure.cjs <client dir with node_modules> > results.json
const { createRequire } = require('node:module');
const req = createRequire(process.argv[2] + '/package.json');
const { chromium } = req('playwright');

const SERVERS = { develop: 'http://localhost:4201', branch: 'http://localhost:4200' };
const WIDTHS = [360, 840, 1280];

/** The buttons of the measure section, by role in DOM order after its heading. */
async function section(page) {
  return page.evaluate(() => {
    const h3 = [...document.querySelectorAll('h3')].find((h) => /50[.,]000/.test(h.textContent));
    const out = [];
    let node = h3.nextElementSibling;
    while (node && node.tagName !== 'WJ-GRID') {
      out.push(node);
      node = node.nextElementSibling;
    }
    window.__measure = { toggles: out[0].querySelectorAll('button'), rows: out.slice(1) };
    return out.length;
  });
}

async function runRow(page, index) {
  await page.evaluate((i) => {
    const row = window.__measure.rows[i];
    row.querySelector('button').click();
  }, index);
  await page.waitForFunction(
    (i) => {
      const row = window.__measure.rows[i];
      return !row.querySelector('button').disabled && row.querySelector('p').textContent.trim().length > 0;
    },
    index,
    { timeout: 120000 },
  );
  return page.evaluate((i) => window.__measure.rows[i].querySelector('p').textContent.trim(), index);
}

async function open(browser, url, width, { rtl, text200, sizing }) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(url + '/dev/patterns', { waitUntil: 'networkidle' });
  await page.waitForSelector('h3');
  await page.evaluate(
    ({ rtl, text200 }) => {
      if (rtl) document.documentElement.dir = 'rtl';
      if (text200) document.documentElement.style.fontSize = '200%';
    },
    { rtl, text200 },
  );
  await section(page);
  await page.evaluate((s) => window.__measure.toggles[s === 'fixed' ? 0 : 1].click(), sizing);
  await page.waitForTimeout(300);
  return page;
}

function parseAlignment(text) {
  const [count, gap] = text.match(/[\d.]+/g).map(Number);
  const cells = [...text.matchAll(/(-?[\d.]+)\+([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  return { count, gap, cells };
}

(async () => {
  const browser = await chromium.launch();
  const results = [];
  for (const sizing of ['flexible', 'fixed']) {
    for (const width of WIDTHS) {
      for (const rtl of [false, true]) {
        for (const text200 of [false, true]) {
          const row = { sizing, width, rtl, text200 };
          for (const [name, url] of Object.entries(SERVERS)) {
            const page = await open(browser, url, width, { rtl, text200, sizing });
            row[name] = parseAlignment(await runRow(page, 4));
            await page.close();
          }
          const a = row.develop.cells;
          const b = row.branch.cells;
          row.maxDiff = Math.max(
            0,
            ...a.map((c, i) => (b[i] ? Math.max(Math.abs(c[0] - b[i][0]), Math.abs(c[1] - b[i][1])) : Infinity)),
          );
          row.sameCount = a.length === b.length;
          results.push(row);
          console.error(JSON.stringify({ sizing, width, rtl, text200, gapDev: row.develop.gap, gapBranch: row.branch.gap, maxDiff: row.maxDiff }));
        }
      }
    }
  }
  const drags = [];
  for (const sizing of ['fixed', 'flexible']) {
    for (const [name, url] of Object.entries(SERVERS)) {
      for (let run = 0; run < 3; run++) {
        const page = await open(browser, url, 1280, { rtl: false, text200: false, sizing });
        const text = await runRow(page, 2);
        // "dropped frames X % · p95 Y ms · max Z ms · mean W ms": skip the 95 of "p95".
        const [dropped, , p95, max, mean] = text.match(/[\d.]+/g).map(Number);
        drags.push({ sizing, name, run, dropped, p95, max, mean });
        console.error(JSON.stringify(drags.at(-1)));
        await page.close();
      }
    }
  }
  console.log(JSON.stringify({ results, drags }, null, 1));
  await browser.close();
})();
