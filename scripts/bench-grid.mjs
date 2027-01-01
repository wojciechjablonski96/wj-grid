// The wj-grid benchmark driver (#271, docs/designs/wj-grid-271-performance-benchmark.md § 5).
// It serves the production build of the bench app (`npm run build:bench`, dist/wj-grid-bench)
// from a local static server.
// - `--serve` keeps the server up for a manual run in any browser (`npm run bench:grid:serve`).
// - With no flag it measures in headless Chromium through `window.wjGridBench`, compares each
//   median with projects/wj-grid-bench/budgets.json and writes bench-results/wj-grid-bench.json.
//   Exit code: 0 pass, 1 a budget missed (0 with `--report-only`), 2 the run itself failed.
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { budgetMistakes } from './bench-budgets.mjs';

const ROOT = fileURLToPath(new URL('../dist/wj-grid-bench/browser/', import.meta.url));
const BUDGETS = fileURLToPath(new URL('../projects/wj-grid-bench/budgets.json', import.meta.url));
const RESULTS = fileURLToPath(new URL('../bench-results/', import.meta.url));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const ROWS = 50_000;
/** The rows of the `wide` group, with 100 columns (#294), and of the pivot (#888). */
const WIDE_ROWS = 100_000;
const SAMPLES = 5;
const SCROLL_STEPS = 240;
/** The share of the budget above which a passing value warns (D6). */
const WARN_SHARE = 0.85;
/** The idle pause before a missed measurement is taken again (D5). */
const RETRY_PAUSE_MS = 2000;
const MIN_TIMEOUT_MS = 30_000;
const FRAME_MS = 16.7;
/** A scroll's task time per step at or below this means the metric did not move (§ 5). */
const MIN_TASK_PER_STEP_MS = 0.01;

const LAUNCH_ARGS = [
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--js-flags=--expose-gc',
];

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

/** A failure of the run itself, not of a budget: exit code 2 (§ 5). */
class RunError extends Error {}

/** A probe of one timed window API call: its value is the call's result, in ms. */
function timedProbe(key, method, args = []) {
  return {
    keys: [key],
    async sample(session) {
      return { values: { [key]: await callApi(session, method, args) } };
    },
  };
}

function sortProbe(key, columnId, direction, accented = false) {
  return timedProbe(key, 'sort', [{ columnId, direction }, accented]);
}

/**
 * One scroll sample along `axis` gives both its task time per step and its longest frame (D4).
 * The keys start with `prefix`: `scroll` for a table, `cards` for cards (#328), `wide` for 100,000
 * rows and 100 columns (#294).
 */
function scrollProbe(axis, prefix = 'scroll') {
  const taskKey = `${prefix}.${axis}.taskPerStep`;
  const frameKey = `${prefix}.${axis}.longestFrame`;
  return {
    keys: [taskKey, frameKey],
    async sample(session) {
      await callApi(session, 'prepareScroll');
      const before = await taskDuration(session.cdp);
      const cost = await callApi(session, 'scroll', [axis, SCROLL_STEPS], SCROLL_STEPS * FRAME_MS);
      const taskPerStep = (((await taskDuration(session.cdp)) - before) * 1000) / cost.steps;
      if (!(taskPerStep > MIN_TASK_PER_STEP_MS)) {
        throw new RunError(`${taskKey}: TaskDuration did not move (${taskPerStep} ms per step)`);
      }
      return { values: { [taskKey]: taskPerStep, [frameKey]: cost.longestFrameMs }, cost };
    },
  };
}

/** The groups of D4: each runs in a fresh page, on the data set its `load` arguments give. */
const GROUPS = [
  { load: [ROWS, 30, 'fixed'], probes: [timedProbe('firstPaint.fixed', 'firstPaint')] },
  { load: [ROWS, 8, 'flexible'], probes: [timedProbe('firstPaint.flexible', 'firstPaint')] },
  { load: [ROWS, 30, 'wrapped'], probes: [timedProbe('firstPaint.wrapped', 'firstPaint')] },
  {
    load: [ROWS, 30, 'fixed'],
    probes: [
      sortProbe('sort.text.asc', 'c0', 'asc'),
      sortProbe('sort.text.desc', 'c0', 'desc'),
      sortProbe('sort.number.asc', 'c1', 'asc'),
      sortProbe('sort.number.desc', 'c1', 'desc'),
      sortProbe('sort.accent.asc', 'c0', 'asc', true),
    ],
  },
  { load: [ROWS, 30, 'fixed'], probes: [scrollProbe('block'), scrollProbe('inline')] },
  { load: [ROWS, 8, 'phone', 'cards'], probes: [scrollProbe('block', 'cards')] },
  {
    load: [ROWS, 8, 'phone'],
    probes: [
      timedProbe('switch.toCards', 'switchLayout', ['cards']),
      timedProbe('switch.toTable', 'switchLayout', ['table']),
    ],
  },
  { load: [WIDE_ROWS, 8, 'fixed'], probes: [timedProbe('pivot.on', 'pivot')] },
  { load: [WIDE_ROWS, 8, 'fixed'], probes: [timedProbe('chart.read', 'chart')] },
  // The tree makes its own 10,000 rows from the cells of these.
  { load: [ROWS, 8, 'fixed'], probes: [timedProbe('serverTree.block', 'serverTree')] },
  {
    load: [WIDE_ROWS, 100, 'wide'],
    probes: [
      timedProbe('wide.firstPaint', 'firstPaint'),
      sortProbe('wide.sort.text.asc', 'c0', 'asc'),
      scrollProbe('block', 'wide'),
      scrollProbe('inline', 'wide'),
      // Last: the texts it reads stay in memory.
      timedProbe('wide.quickFilter.first', 'quickFilter', ['alpha']),
    ],
  },
];

const MEASUREMENT_KEYS = GROUPS.flatMap((group) => group.probes.flatMap((probe) => probe.keys));

/**
 * Calls `window.wjGridBench[method](...args)` in the session's page, racing a timeout of
 * max(30 s, 3 × `expectedMs`) (§ 5). A rejection, a timeout or a page error is a run error.
 */
async function callApi(session, method, args = [], expectedMs = 0) {
  const timeoutMs = Math.max(MIN_TIMEOUT_MS, 3 * expectedMs);
  let timer;
  const timeout = new Promise((_, fail) => {
    timer = setTimeout(
      () => fail(new RunError(`wjGridBench.${method}: no answer in ${timeoutMs} ms`)),
      timeoutMs,
    );
  });
  const call = session.page.evaluate(
    ([name, values]) => globalThis.wjGridBench[name](...values),
    [method, args],
  );
  let result;
  try {
    result = await Promise.race([call, timeout]);
  } catch (error) {
    throw error instanceof RunError
      ? error
      : new RunError(`wjGridBench.${method}: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }
  if (session.errors.length > 0) {
    throw new RunError(session.errors.join('\n'));
  }
  return result;
}

/** The page's total task time so far, in seconds, from Chromium's performance metrics. */
async function taskDuration(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const metric = metrics.find((candidate) => candidate.name === 'TaskDuration');
  if (!metric) {
    throw new RunError('The TaskDuration metric is missing');
  }
  return metric.value;
}

/** A fresh page on the bench app with its API ready, its errors collected and its data loaded. */
async function openSession(context, url, group) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console.error: ${message.text()} (${message.location().url})`);
    }
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => globalThis.wjGridBench, undefined, {
    timeout: MIN_TIMEOUT_MS,
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const session = { page, cdp, errors };
  await callApi(session, 'load', group.load);
  return session;
}

/** One warm-up and SAMPLES kept samples of `probe`, per measurement key. */
async function runProbe(probe, session) {
  const warmup = await probe.sample(session);
  const kept = [];
  for (let i = 0; i < SAMPLES; i++) {
    kept.push(await probe.sample(session));
  }
  return Object.fromEntries(
    probe.keys.map((key) => [
      key,
      {
        warmup: warmup.values[key],
        samples: kept.map((sample) => sample.values[key]),
        costs: warmup.cost ? kept.map((sample) => sample.cost) : undefined,
      },
    ]),
  );
}

/** Runs `probes` of `group` (all of them by default) in a fresh page. */
async function runGroup(context, url, group, probes = group.probes) {
  const session = await openSession(context, url, group);
  try {
    const results = {};
    for (const probe of probes) {
      Object.assign(results, await runProbe(probe, session));
    }
    return results;
  } finally {
    await session.page.close();
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** `info` without a budget, else `miss` over it, `warn` above 85 % of it, `pass` (D6). */
function verdictOf(value, budget) {
  if (budget === null) {
    return 'info';
  }
  if (value > budget) {
    return 'miss';
  }
  return value > WARN_SHARE * budget ? 'warn' : 'pass';
}

/** Reads budgets.json: a mistake in it is a run error, so that no measurement passes unchecked. */
async function readBudgets() {
  const budgets = JSON.parse(await readFile(BUDGETS, 'utf8'));
  const mistakes = budgetMistakes(budgets, MEASUREMENT_KEYS);
  if (mistakes.length > 0) {
    throw new RunError(`budgets.json is wrong: ${mistakes.join('; ')}`);
  }
  return budgets;
}

/** The report entry of one measurement: the verdict follows the retry when there is one (D5). */
function entryOf(key, measured, retried, limits) {
  const value = median(measured.samples);
  const retry = retried ? { ...retried, median: median(retried.samples) } : null;
  const verdict = verdictOf(retry ? retry.median : value, limits.budget);
  const entry = {
    bar: limits.bar,
    budget: limits.budget,
    warmup: measured.warmup,
    samples: measured.samples,
    median: value,
    retry,
    verdict,
    passedOnRetry: retry !== null && verdict !== 'miss',
    overBar: limits.budget !== null && limits.budget > limits.bar,
  };
  if (key.endsWith('.longestFrame')) {
    entry.max = Math.max(...measured.samples);
  }
  if (measured.costs) {
    entry.costs = measured.costs;
  }
  return entry;
}

/** Every group, then each group again in a fresh page for its measurements that missed (D5). */
async function measureAll(context, url, budgets, report) {
  const measured = {};
  for (const group of GROUPS) {
    Object.assign(measured, await runGroup(context, url, group));
  }
  const missed = (key) =>
    verdictOf(median(measured[key].samples), budgets.measurements[key].budget) === 'miss';
  const retried = {};
  for (const group of GROUPS) {
    const probes = group.probes.filter((probe) => probe.keys.some(missed));
    if (probes.length > 0) {
      await sleep(RETRY_PAUSE_MS);
      Object.assign(retried, await runGroup(context, url, group, probes));
    }
  }
  for (const key of MEASUREMENT_KEYS) {
    const retry = missed(key) ? retried[key] : undefined;
    report.measurements[key] = entryOf(key, measured[key], retry, budgets.measurements[key]);
  }
}

/**
 * The checked-out commit, read from .git rather than by running git: no PATH lookup.
 * Null in a worktree, a packed ref or anywhere else this simple reading does not cover.
 */
async function gitCommit() {
  const git = fileURLToPath(new URL('../.git/', import.meta.url));
  try {
    const head = (await readFile(join(git, 'HEAD'), 'utf8')).trim();
    const ref = /^ref: (.+)$/.exec(head)?.[1];
    return ref ? (await readFile(join(git, ref), 'utf8')).trim() : head;
  } catch {
    return null;
  }
}

/** What the page renders with, and whether it exposes gc() (D7). */
async function pageEnvironment(context, url) {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'load' });
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      const renderer = info ? info.UNMASKED_RENDERER_WEBGL : gl?.RENDERER;
      return {
        webglRenderer: gl ? gl.getParameter(renderer) : null,
        gcAvailable: typeof globalThis.gc === 'function',
      };
    });
  } finally {
    await page.close();
  }
}

/** The environment of D7, at the start of the run. */
async function environment(chromium, browser, context, url) {
  return {
    os: `${os.type()} ${os.release()} ${os.arch()}`,
    cpuModel: os.cpus()[0]?.model.trim() ?? null,
    vCpus: os.availableParallelism(),
    memoryBytes: os.totalmem(),
    loadAverageStart: os.loadavg(),
    loadAverageEnd: null,
    browserExecutable: chromium.executablePath(),
    browserVersion: browser.version(),
    browserArgs: LAUNCH_ARGS,
    ...(await pageEnvironment(context, url)),
    node: process.version,
    commit: process.env.GITHUB_PR_HEAD_SHA || process.env.GITHUB_SHA || (await gitCommit()),
    runner: process.env.RUNNER_NAME || os.hostname(),
  };
}

function ms(value) {
  return typeof value === 'number' ? `${value.toFixed(1)} ms` : '';
}

/** The value cell: the median, and for a longest frame the highest sample too (D4). */
function valueCell(entry) {
  return entry.max === undefined ? ms(entry.median) : `${ms(entry.median)} (max ${ms(entry.max)})`;
}

function budgetCell(entry) {
  if (entry.budget === null) {
    return '—';
  }
  return entry.overBar ? `${ms(entry.budget)} (over bar)` : ms(entry.budget);
}

function markdown(report) {
  const lines = [
    '## wj-grid bench',
    '',
    '| Measurement | Bar | Budget | Value | Retry | Verdict |',
    '| :-- | --: | --: | --: | --: | :-- |',
  ];
  for (const [key, entry] of Object.entries(report.measurements)) {
    const verdict = entry.passedOnRetry ? `${entry.verdict} on retry` : entry.verdict;
    const retry = entry.retry ? ms(entry.retry.median) : '';
    lines.push(
      `| ${key} | ${ms(entry.bar)} | ${budgetCell(entry)} | ${valueCell(entry)} | ${retry} | ${verdict} |`,
    );
  }
  if (report.error) {
    lines.push('', `**Run error:** ${report.error}`);
  }
  lines.push('', '| Environment | |', '| :-- | :-- |');
  for (const [name, value] of Object.entries(report.environment ?? {})) {
    lines.push(`| ${name} | ${typeof value === 'object' ? JSON.stringify(value) : value} |`);
  }
  return `${lines.join('\n')}\n`;
}

/** Writes the JSON report, prints the table and the warnings, and adds it to the job summary. */
async function publish(report, budgets) {
  await mkdir(RESULTS, { recursive: true });
  await writeFile(join(RESULTS, 'wj-grid-bench.json'), `${JSON.stringify(report, null, 2)}\n`);
  const table = markdown(report);
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, table);
  }
  for (const [key, entry] of Object.entries(report.measurements)) {
    if (entry.verdict === 'warn') {
      console.log(`::warning::wj-grid bench: ${key} is above 85 % of its budget`);
    }
  }
  const cpuModels = budgets?.calibration?.cpuModels ?? [];
  const cpu = report.environment?.cpuModel;
  if (cpuModels.length > 0 && cpu && !cpuModels.includes(cpu)) {
    console.log(`::warning::wj-grid bench: the budgets were calibrated on another CPU than ${cpu}`);
  }
}

/** 2 on a run error, else 1 when a measurement missed its retry too, unless report-only. */
function exitCode(report, reportOnly) {
  if (report.error) {
    return 2;
  }
  const missed = Object.values(report.measurements).some((entry) => entry.verdict === 'miss');
  return missed && !reportOnly ? 1 : 0;
}

/** The measured run (§ 5): the report is written whatever happens. */
async function benchRun(reportOnly) {
  const { chromium } = await import('playwright');
  const report = { schemaVersion: 1, environment: null, measurements: {}, error: null };
  let budgets;
  let server;
  let browser;
  try {
    budgets = await readBudgets();
    const started = await startServer();
    server = started.server;
    browser = await chromium.launch({ channel: 'chromium', headless: true, args: LAUNCH_ARGS });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    report.environment = await environment(chromium, browser, context, started.url);
    await measureAll(context, started.url, budgets, report);
  } catch (error) {
    report.error = error instanceof RunError ? error.message : String(error?.stack ?? error);
  } finally {
    if (report.environment) {
      report.environment.loadAverageEnd = os.loadavg();
    }
    await browser?.close();
    server?.close();
  }
  await publish(report, budgets);
  return exitCode(report, reportOnly);
}

if (!(await isFile(join(ROOT, 'index.html')))) {
  console.error('wj-grid-bench: no build found; run `npm run build:bench` first.');
  process.exit(2);
}
if (process.argv.includes('--serve')) {
  const { url } = await startServer();
  console.log(`wj-grid-bench: ${url} (Ctrl+C to stop)`);
} else {
  process.exitCode = await benchRun(process.argv.includes('--report-only'));
}
