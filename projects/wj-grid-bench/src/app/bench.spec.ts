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

describe('Bench', () => {
  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BENCH_ROW_COUNT, useValue: 20 },
        { provide: GridMeasure, useClass: QuickMeasure },
      ],
    });
    fixture = TestBed.createComponent(Bench);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows the toolbar and the grid on the generated data', () => {
    expect(page.querySelector('h1')?.textContent).toContain('Performance: 20 rows × 30 columns');
    expect(Array.from(page.querySelectorAll('option'), (o) => o.textContent?.trim())).toEqual([
      'Fixed widths',
      'Flexible widths',
      'Wrapped text',
      '100 columns',
    ]);
    expect(page.querySelectorAll('button').length).toBe(6);
    expect(page.querySelector('wj-grid')).not.toBeNull();
  });

  it('changes the column set from the select', async () => {
    const select = page.querySelector('select') as HTMLSelectElement;
    select.value = 'wide';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(page.querySelector('h1')?.textContent).toContain('20 rows × 100 columns');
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

  it('makes every fifth row 4.5 rem tall', async () => {
    await measure('Measure column geometry', 'alignment');
    const tall = (): number => rows().filter((row) => row.offsetHeight >= 72).length;
    expect(tall()).toBe(0);
    await check('Tall rows');
    expect(tall()).toBeGreaterThan(0);
  });
});
