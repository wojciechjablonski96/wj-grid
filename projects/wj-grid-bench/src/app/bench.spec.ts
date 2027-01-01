import { Injectable } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BENCH_ROW_COUNT, Bench } from './bench';
import { GridMeasure, ScrollOptions } from './grid-measure';

/** The real measurements, run for 50 ms instead of 4 s. */
@Injectable()
class QuickMeasure extends GridMeasure {
  override scrollFrames(el: HTMLElement, options: ScrollOptions = {}): Promise<readonly number[]> {
    return super.scrollFrames(el, { ...options, durationMs: 50 });
  }

  override bandCoverage(host: HTMLElement, options: ScrollOptions = {}): Promise<number> {
    return super.bandCoverage(host, { ...options, durationMs: 50 });
  }

  override dragFrames(handle: HTMLElement): Promise<readonly number[]> {
    return super.dragFrames(handle, 50);
  }
}

let fixture: ComponentFixture<Bench>;
let page: HTMLElement;

function button(label: string): HTMLButtonElement {
  const found = Array.from(page.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!found) throw new Error(`No button "${label}"`);
  return found;
}

function statusTexts(): string {
  return Array.from(page.querySelectorAll('[role="status"]'), (p) => p.textContent?.trim()).join(
    ' ',
  );
}

function rows(): HTMLElement[] {
  return Array.from(page.querySelectorAll<HTMLElement>('[role="row"]'));
}

/** Of the first rows: how many are kept around the view changes with the heights measured before. */
function firstTexts(): (string | null)[] {
  return rows()
    .slice(0, 10)
    .map((row) => row.textContent);
}

function check(label: string): Promise<void> {
  const box = Array.from(page.querySelectorAll('label'))
    .find((candidate) => candidate.textContent?.trim() === label)
    ?.querySelector('input') as HTMLInputElement;
  box.checked = true;
  box.dispatchEvent(new Event('change'));
  return fixture.whenStable();
}

/** Clicks a measurement button and waits for its result on the page; returns the logged result. */
async function measure(label: string, logged: string): Promise<string> {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  button(label).click();
  await fixture.whenStable();
  expect(button('Measure').disabled).toBe(true);
  await vi.waitFor(() => expect(log).toHaveBeenCalled(), { timeout: 10_000 });
  await fixture.whenStable();
  expect(button('Measure').disabled).toBe(false);
  const line = String(log.mock.calls[0][0]);
  log.mockRestore();
  expect(line).toContain(`wj-grid bench, ${logged}: `);
  const result = line.slice(line.indexOf(': ') + 2);
  expect(statusTexts()).toContain(result);
  return result;
}

async function setUp(): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      { provide: BENCH_ROW_COUNT, useValue: 20 },
      { provide: GridMeasure, useClass: QuickMeasure },
    ],
  });
  fixture = TestBed.createComponent(Bench);
  page = fixture.nativeElement;
  await fixture.whenStable();
}

describe('Bench', () => {
  beforeEach(setUp);

  it('shows the toolbar and the grid on the generated data', () => {
    expect(page.querySelector('h1')?.textContent).toContain('Performance: 20 rows × 30 columns');
    expect(
      Array.from(page.querySelectorAll('select:not(.row-count) option'), (o) =>
        o.textContent?.trim(),
      ),
    ).toEqual(['Fixed widths', 'Flexible widths', 'Wrapped text', '100 columns', 'Phone width']);
    expect(page.querySelectorAll('button').length).toBe(19);
    expect(page.querySelector('wj-grid')).not.toBeNull();
  });

  it('changes the column set from the select', async () => {
    const select = page.querySelector('select') as HTMLSelectElement;
    select.value = 'wide';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(page.querySelector('h1')?.textContent).toContain('20 rows × 100 columns');
  });

  it('changes the number of rows from the select', async () => {
    const select = page.querySelector<HTMLSelectElement>('.row-count')!;
    expect(Array.from(select.options, (option) => option.value)).toEqual(['20', '100000']);
    select.value = '100000';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(page.querySelector('h1')?.textContent).toContain('100,000 rows × 30 columns');
  });

  it('measures the first frame and scrolling, from an empty grid each time', async () => {
    expect(await measure('Measure', 'scroll')).toMatch(/^First frame [\d.]+ ms · dropped frames/);
    expect(await measure('Measure', 'scroll')).toMatch(/^First frame [\d.]+ ms/);
  });

  it('measures sorting and leaves the grid unsorted', async () => {
    const result = await measure('Measure sorting', 'sort');
    expect(result).toMatch(/text [\d.]+ ms · number [\d.]+ ms · accented text [\d.]+ ms$/);
    expect(page.querySelector('[aria-sort="ascending"], [aria-sort="descending"]')).toBeNull();
  });

  it('measures changed rows and leaves the rows as they were', async () => {
    const result = await measure('Measure changed rows', 'changes');
    expect(result).toMatch(/^100 changed rows .* text [\d.]+ ms .* number [\d.]+ ms/);
  });

  it('measures filtering and leaves every row', async () => {
    const result = await measure('Measure filtering', 'filter');
    expect(result).toMatch(
      /text [\d.]+ ms · sorted rows [\d.]+ ms · list of values [\d.]+ ms · quick filter, first word [\d.]+ ms, then [\d.]+ ms · select all rows [\d.]+ ms, one row less [\d.]+ ms · range of every cell, one row less [\d.]+ ms$/,
    );
    expect(page.querySelector('dialog')).toBeNull();
    expect(page.querySelector('[role=grid]')?.getAttribute('aria-rowcount')).toBe('21');
  });

  it('measures calculated columns and takes them away', async () => {
    const result = await measure('Measure calculated columns', 'calculated');
    expect(result).toMatch(
      /the number they read [\d.]+ ms · calculated number [\d.]+ ms · calculated text [\d.]+ ms$/,
    );
    expect(page.querySelector('wj-grid-calculated-columns')).toBeNull();
    expect(page.textContent).not.toContain('Gross');
  });

  it('measures formulas and takes them away', async () => {
    const result = await measure('Measure formulas', 'formulas');
    expect(result).toMatch(/one changed number [\d.]+ ms · sort by the total [\d.]+ ms$/);
    expect(page.querySelector('wj-grid-formulas, [aria-sort="ascending"]')).toBeNull();
    expect(page.querySelector('wj-grid')!.textContent).not.toContain('Running');
  });

  it('measures finding and leaves no mark', async () => {
    const result = await measure('Measure finding', 'find');
    expect(result).toMatch(
      /first letter [\d.]+ ms · one more [\d.]+ ms · one less [\d.]+ ms · scrolling the marks: /,
    );
    expect(page.querySelector('wj-grid-find, [data-wj-grid-find]')).toBeNull();
    expect(CSS.highlights.size).toBe(0);
  });

  it('measures a pivot and takes it away', async () => {
    await measure('Measure sorting', 'sort');
    const shown = [rows()[0].textContent, rows()[1].textContent];
    const result = await measure('Measure a pivot', 'pivot');
    expect(result).toMatch(/pivot [\d.]+ ms · sort by a column of it [\d.]+ ms$/);
    expect(page.querySelector('wj-grid-pivot, [aria-sort="ascending"]')).toBeNull();
    expect([rows()[0].textContent, rows()[1].textContent]).toEqual(shown);
  });

  it('measures groups and leaves the rows without', async () => {
    const result = await measure('Measure groups', 'groups');
    expect(result).toMatch(
      /group [\d.]+ ms · close one [\d.]+ ms · open all [\d.]+ ms · with row numbers: close one [\d.]+ ms · open all [\d.]+ ms$/,
    );
    expect(page.querySelector('[role=treegrid]')).toBeNull();
  });

  it('measures a tree and leaves the rows without', async () => {
    const result = await measure('Measure a tree', 'tree');
    expect(result).toMatch(
      /open one [\d.]+ ms · open 1 rows [\d.]+ ms · select [1-9]\d* rows from the first [\d.]+ ms · next word of the quick filter [\d.]+ ms$/,
    );
    expect(page.querySelector('[role=treegrid]')).toBeNull();
  });

  it('measures the tree of a server and leaves the rows as they were', async () => {
    await measure('Measure sorting', 'sort');
    const shown = firstTexts();
    const result = await measure('Measure the tree of a server', 'serverTree');
    expect(result).toMatch(/one more block [\d.]+ ms$/);
    expect(page.querySelector('[role=treegrid]')).toBeNull();
    expect(firstTexts()).toEqual(shown);
  });

  it('measures a chart and takes it away', async () => {
    await measure('Measure sorting', 'sort');
    const headers = page.querySelectorAll('[role="columnheader"]').length;
    const result = await measure('Measure a chart', 'chart');
    expect(result).toMatch(/every row of three columns [\d.]+ ms$/);
    expect(page.querySelector('wj-grid-chart')).toBeNull();
    expect(page.querySelectorAll('[role="columnheader"]').length).toBe(headers);
  });

  it('measures row details and leaves the rows without', async () => {
    const result = await measure('Measure row details', 'details');
    expect(result).toMatch(/open the first [\d.]+ ms · one more [\d.]+ ms · 2 shown$/);
    expect(page.querySelector('[data-wj-grid-detail-toggle]')).toBeNull();
  });

  it('measures repeated values and leaves the columns without', async () => {
    const result = await measure('Measure repeated values', 'runs');
    expect(result).toMatch(/^Scrolling repeated values: dropped frames .* · [1-9]\d* hidden$/);
    expect(page.querySelector('.run-value')).toBeNull();
  });

  it('measures dragging the first column', async () => {
    expect(await measure('Measure dragging', 'drag')).toMatch(/^Dragging a column: dropped/);
  });

  it('measures moving and hiding a column, then restores the columns', async () => {
    const result = await measure('Measure move and hide', 'columns');
    expect(result).toMatch(/through columns, move [\d.]+ ms · hide [\d.]+ ms; through order/);
    // The order is back: the shown headers count up from the first column. How many show depends
    // on the grid's width, as columns 2-9 hide below 50 rem.
    const headers = Array.from(page.querySelectorAll('[role="columnheader"]'), (header) =>
      Number(header.textContent?.trim()),
    );
    expect(headers[0]).toBe(1);
    expect(headers).toEqual([...headers].sort((x, y) => x - y));
  });

  it('measures the column geometry', async () => {
    expect(await measure('Measure column geometry', 'alignment')).toMatch(/^\d+ columns · largest/);
  });

  it('measures scrolling sideways', async () => {
    const result = await measure('Measure sideways', 'sideways');
    expect(result).toMatch(/^Scrolling sideways: at 50 px per frame p95 [\d.]+ ms/);
    expect(result).toMatch(/ · \d+ cells in the data rows$/);
  });

  it('pins a copy of the first row at the top and at the bottom', async () => {
    await measure('Measure column geometry', 'alignment');
    expect(page.querySelectorAll('.pinned-row').length).toBe(0);
    await check('With pinned rows');
    expect(page.querySelectorAll('.pinned-rows.top .pinned-row').length).toBe(1);
    expect(page.querySelectorAll('.pinned-rows.bottom .pinned-row').length).toBe(1);
  });

  it('measures a chart with pinned rows too', async () => {
    await measure('Measure column geometry', 'alignment');
    await check('With pinned rows');
    expect(await measure('Measure a chart', 'chart')).toMatch(
      /every row of three columns [\d.]+ ms$/,
    );
  });

  it('makes every fifth row 4.5 rem tall', async () => {
    await measure('Measure column geometry', 'alignment');
    const tall = (): number => rows().filter((row) => row.offsetHeight >= 72).length;
    expect(tall()).toBe(0);
    await check('Tall rows');
    expect(tall()).toBeGreaterThan(0);
  });

  it('offers in cards only what needs no header', async () => {
    await measure('Measure column geometry', 'alignment');
    await check('Cards');
    expect(page.querySelectorAll('.card').length).toBeGreaterThan(0);
    const disabled = Array.from(page.querySelectorAll('button'))
      .filter((candidate) => candidate.disabled)
      .map((candidate) => candidate.textContent?.trim());
    expect(disabled).toEqual([
      'Measure a chart',
      'Measure repeated values',
      'Measure dragging',
      'Measure column geometry',
      'Measure sideways',
    ]);
  });

  it('measures switching the layout, then shows the one it found', async () => {
    const select = page.querySelector('select') as HTMLSelectElement;
    select.value = 'phone';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await check('Cards');
    const result = await measure('Measure switching layout', 'switch');
    expect(result).toMatch(/to cards [\d.]+ ms · to table [\d.]+ ms$/);
    expect(page.querySelectorAll('.card').length).toBeGreaterThan(0);
  });
});

/** Read before any spy. */
const original = GridMeasure.prototype.timeToRender;

function api(): NonNullable<Window['wjGridBench']> {
  const found = window.wjGridBench;
  if (!found) throw new Error('No window.wjGridBench');
  return found;
}

function gridElement(): HTMLElement {
  return page.querySelector('wj-grid') as HTMLElement;
}

/** What `look` finds on the page when each timed write settles, the untimed ones too. */
async function seenDuring<T>(look: () => T, work: () => Promise<unknown>): Promise<readonly T[]> {
  const seen: T[] = [];
  const timed = vi.spyOn(GridMeasure.prototype, 'timeToRender');
  timed.mockImplementation(async function (this: GridMeasure, ...args) {
    const time = await original.apply(this, args);
    seen.push(look());
    return time;
  });
  try {
    await work();
  } finally {
    timed.mockRestore();
  }
  return seen;
}

describe('Bench window API (#271)', () => {
  beforeEach(setUp);

  it('refuses to measure before data is loaded', async () => {
    await expect(api().firstPaint()).rejects.toThrow('wjGridBench: no data loaded');
    await expect(api().sort({ columnId: 'c0', direction: 'asc' })).rejects.toThrow(
      'no data loaded',
    );
    await expect(api().prepareScroll()).rejects.toThrow('no data loaded');
    await expect(api().scroll('block', 1)).rejects.toThrow('no data loaded');
    await expect(api().switchLayout('cards')).rejects.toThrow('no data loaded');
    await expect(api().quickFilter('alpha')).rejects.toThrow('no data loaded');
    await expect(api().pivot()).rejects.toThrow('no data loaded');
    await expect(api().chart()).rejects.toThrow('no data loaded');
    await expect(api().serverTree()).rejects.toThrow('no data loaded');
  });

  it('runs one call at a time', async () => {
    const loading = api().load(200, 30, 'fixed');
    await expect(api().firstPaint()).rejects.toThrow('wjGridBench: busy');
    await expect(api().switchLayout('cards')).rejects.toThrow('wjGridBench: busy');
    await loading;
    expect(await api().firstPaint()).toBeGreaterThanOrEqual(0);
  });

  it('times the first paint of the loaded rows', async () => {
    await api().load(200, 8, 'flexible');
    const time = await api().firstPaint();
    expect(Number.isFinite(time) && time >= 0).toBe(true);
    expect(rows().length).toBeGreaterThan(1);
  });

  it('re-sorts on every call, also with the same key', async () => {
    await api().load(200, 30, 'fixed');
    const key = { columnId: 'c0', direction: 'desc' } as const;
    expect(await api().sort(key)).toBeGreaterThanOrEqual(0);
    expect(await api().sort(key)).toBeGreaterThanOrEqual(0);
    expect(await api().sort({ columnId: 'c1', direction: 'asc' })).toBeGreaterThanOrEqual(0);
  });

  it('sorts accented text, then restores the columns', async () => {
    await api().load(200, 30, 'fixed');
    expect(await api().sort({ columnId: 'c0', direction: 'asc' }, true)).toBeGreaterThanOrEqual(0);
    await fixture.whenStable();
    expect(gridElement().textContent).not.toContain('Élan');
  });

  /** The texts of 200 rows are folded with one call each. */
  it('folds every text in the timed part of a first word, each time', async () => {
    await api().load(200, 8, 'fixed');
    const lowered = vi.spyOn(String.prototype, 'toLowerCase');
    const timed = vi.spyOn(GridMeasure.prototype, 'timeToRender');
    const foldsBefore: number[] = [];
    timed.mockImplementation(function (this: GridMeasure, ...args) {
      foldsBefore.push(lowered.mock.calls.length);
      return original.apply(this, args);
    });
    try {
      for (let sample = 0; sample < 2; sample++) {
        lowered.mockClear();
        foldsBefore.length = 0;
        await api().quickFilter('alpha');
        // The last two: the timed write, then the one that takes the word away.
        const [start, end] = foldsBefore.slice(-2);
        expect(end - start).toBeGreaterThanOrEqual(200);
      }
    } finally {
      timed.mockRestore();
      lowered.mockRestore();
    }
  });

  it.each(['a', 'zebra'])('refuses the word "%s", which leaves out none or all', async (word) => {
    await api().load(200, 8, 'fixed');
    await expect(api().quickFilter(word)).rejects.toThrow('wjGridBench: no work measured');
  });

  it('leaves the rows unsorted and unfiltered for the next measurement', async () => {
    await api().load(200, 8, 'fixed');
    const before = rows().map((row) => row.textContent);
    await api().sort({ columnId: 'c0', direction: 'desc' });
    await api().quickFilter('alpha');
    expect(rows().map((row) => row.textContent)).toEqual(before);
  });

  it('times a pivot, the same each time, and leaves the rows without', async () => {
    await api().load(200, 8, 'fixed');
    const before = rows().map((row) => row.textContent);
    expect(await api().pivot()).toBeGreaterThanOrEqual(0);
    expect(await api().pivot()).toBeGreaterThanOrEqual(0);
    expect(rows().map((row) => row.textContent)).toEqual(before);
    expect(page.querySelector('wj-grid-pivot')).toBeNull();
  });

  it('refuses a pivot of rows that do not have all its columns', async () => {
    await api().load(6, 8, 'fixed');
    await expect(api().pivot()).rejects.toThrow('wjGridBench: no work measured');
    expect(page.querySelector('wj-grid-pivot')).toBeNull();
  });

  it('scrolls only right after a prepare, from the start', async () => {
    await api().load(200, 30, 'fixed');
    await expect(api().scroll('block', 1)).rejects.toThrow('wjGridBench: not prepared');
    const grid = gridElement();
    grid.scrollTop = 200;
    grid.scrollLeft = 200;
    await api().prepareScroll();
    expect([grid.scrollTop, grid.scrollLeft]).toEqual([0, 0]);

    const cost = await api().scroll('block', 20);

    expect(cost.steps).toBe(20);
    for (const value of Object.values(cost)) {
      expect(Number.isFinite(value) && value >= 0).toBe(true);
    }
    await expect(api().scroll('inline', 20)).rejects.toThrow('not prepared');
    await api().prepareScroll();
    expect((await api().scroll('inline', 20)).elapsedMs).toBeGreaterThan(0);
  });

  /** The layouts `work` goes through after the first one, each with its scroll position. */
  async function layoutsDuring(
    work: () => Promise<unknown>,
  ): Promise<{ layout: string; scrollTop: number }[]> {
    const grid = gridElement();
    const shown = (): string => (grid.querySelector('[role="columnheader"]') ? 'table' : 'cards');
    const seen: { layout: string; scrollTop: number }[] = [];
    let last = shown();
    const observer = new MutationObserver(() => {
      if (shown() !== last) {
        last = shown();
        seen.push({ layout: last, scrollTop: grid.scrollTop });
      }
    });
    observer.observe(grid, { childList: true, subtree: true });
    await work();
    observer.disconnect();
    return seen;
  }

  it('starts every switch from the other layout, also when asked for the one shown', async () => {
    await api().load(200, 8, 'phone');
    const toTable = await layoutsDuring(() => api().switchLayout('table'));
    expect(toTable.map((step) => step.layout)).toEqual(['cards', 'table']);
    await api().switchLayout('cards');
    const toCards = await layoutsDuring(() => api().switchLayout('cards'));
    expect(toCards.map((step) => step.layout)).toEqual(['table', 'cards']);
  });

  it('forgets the measured cards before a scroll, from the start', async () => {
    await api().load(200, 8, 'phone', 'cards');
    gridElement().scrollTop = 5000;
    expect(await layoutsDuring(() => api().prepareScroll())).toEqual([
      { layout: 'table', scrollTop: 0 },
      { layout: 'cards', scrollTop: 0 },
    ]);
  });

  it('times a switch to cards and back, more than once', async () => {
    await api().load(200, 8, 'phone');
    for (const layout of ['cards', 'table', 'table', 'cards', 'cards'] as const) {
      const time = await api().switchLayout(layout);
      expect(Number.isFinite(time) && time >= 0).toBe(true);
      expect(page.querySelectorAll('.card').length > 0).toBe(layout === 'cards');
      expect(gridElement().scrollTop).toBeGreaterThan(0);
    }
  });

  it('refuses a switch that starts at the top, as nothing scrolls', async () => {
    await api().load(1, 8, 'phone');
    await expect(api().switchLayout('cards')).rejects.toThrow('wjGridBench: no work measured');
  });

  it('scrolls cards of different heights from the start, still as cards', async () => {
    await api().load(200, 8, 'phone', 'cards');
    expect(gridElement().offsetWidth).toBe(360);
    const heights = Array.from(page.querySelectorAll('.card'), (card) => card.clientHeight);
    expect(new Set(heights).size).toBeGreaterThan(1);
    gridElement().scrollTop = 500;
    await api().prepareScroll();
    expect(gridElement().scrollTop).toBe(0);
    expect(page.querySelectorAll('.card').length).toBeGreaterThan(0);
    expect((await api().scroll('block', 20)).steps).toBe(20);
  });

  it('goes back to a full-width table on the next load', async () => {
    await api().load(200, 8, 'phone', 'cards');
    await api().load(200, 8, 'flexible');
    expect(page.querySelector('.card')).toBeNull();
    expect(gridElement().offsetWidth).toBe(page.offsetWidth);
  });

  it('goes away with the page', () => {
    expect(window.wjGridBench).toBeDefined();
    fixture.destroy();
    expect(window.wjGridBench).toBeUndefined();
  });
});

describe('Bench window API: a chart (#891) and the tree of a server (#885)', () => {
  beforeEach(setUp);

  it('times a chart of every row, the same each time, and leaves the rows without', async () => {
    await api().load(200, 8, 'fixed');
    const before = firstTexts();
    const chartText = (): string | null | undefined =>
      page.querySelector('wj-grid-chart:has(svg.drawing)')?.textContent;
    for (let sample = 0; sample < 2; sample++) {
      const seen = await seenDuring(chartText, () => api().chart());
      expect(seen).toEqual([
        undefined,
        undefined,
        expect.stringMatching(/The first \d+ of 200 are shown\./),
        undefined,
      ]);
    }
    expect(firstTexts()).toEqual(before);
    expect(page.querySelector('wj-grid-chart')).toBeNull();
  });

  it('refuses a chart of rows without numbers', async () => {
    await api().load(200, 1, 'fixed');
    await expect(api().chart()).rejects.toThrow('wjGridBench: no work measured');
    expect(page.querySelector('wj-grid-chart')).toBeNull();
  });

  it('times one more block of a server tree, and leaves the rows without', async () => {
    await api().load(200, 8, 'fixed');
    const before = firstTexts();
    const firstChild = (): string | undefined =>
      page.querySelector('[role=row][aria-level="2"]')?.textContent?.trim();
    for (let sample = 0; sample < 2; sample++) {
      const seen = await seenDuring(firstChild, () => api().serverTree());
      // The first folder is open: a row says that its rows are asked for, until the block comes.
      expect(seen.at(-3)).toBe('Loading more rows');
      expect(seen.at(-2)).toMatch(/^[a-z]+ \d+/);
    }
    expect(page.querySelector('[role=treegrid]')).toBeNull();
    expect(firstTexts()).toEqual(before);
  });

  it('refuses a server tree that asks for nothing, as in a grid out of view', async () => {
    await api().load(200, 8, 'fixed');
    gridElement().style.display = 'none';
    await expect(api().serverTree()).rejects.toThrow('wjGridBench: no work measured');
    expect(page.querySelector('[role=treegrid]')).toBeNull();
  });
});
