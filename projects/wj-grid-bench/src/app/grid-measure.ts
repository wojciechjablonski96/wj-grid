import { Injectable, Injector, afterEveryRender, afterNextRender } from '@angular/core';
import { WjGridColumn, WjGridColumnType } from '@wojciechjablonski/grid-angular';

import type { ScrollCost } from './bench-api';

/** A row of the measurement data set: one value per column. */
export interface MeasureRow {
  id: number;
  cells: (string | number | boolean)[];
}

/** Frame deltas of a scroll run, in ms; `dropped` is a share between 0 and 1. */
export interface FrameStats {
  dropped: number;
  mean: number;
  p95: number;
  max: number;
}

/**
 * How the measure columns are sized: all `width: 8`, the flexible set of #264 (`flex` 1 and 2,
 * a `minWidth`, a `maxWidth`, a fixed width and a pinned first column), all `width: 8` with a
 * first column that wraps text of one to three lines, so rows take their content's height (#268),
 * the wide set of #267: widths of 6 to 12 rem, the first column pinned at the start, the last at
 * the end, the second a row header, or the phone set of #328: the first column a row header, the
 * second a wrapping text of one to three lines, so cards differ in height.
 */
export type MeasureSizing = 'fixed' | 'flexible' | 'wrapped' | 'wide' | 'phone';

/** How a scroll measure moves: along which axis, how many px per frame, and for how long. */
export interface ScrollOptions {
  axis?: 'block' | 'inline';
  step?: number;
  durationMs?: number;
}

/** A cell's place in its row, in px: from the row's start edge, and its width. */
export interface CellGeometry {
  offset: number;
  width: number;
}

/** The header cells' geometry, and how far the first body row is from it at most, in px. */
export interface ColumnAlignment {
  header: CellGeometry[];
  maxGap: number;
}

const TYPES: readonly WjGridColumnType[] = ['text', 'number', 'date', 'boolean'];
/** The `hideBelow` of columns 2-9, in rem (docs/designs/wj-grid-259-phone-layout.md). */
const HIDE_BELOW = 50;
const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'];

/** Deterministic, so every run measures the same data. */
function cell(i: number, j: number): string | number | boolean {
  switch (j % 4) {
    case 0:
      return `${WORDS[(i + j) % WORDS.length]} ${i}`;
    case 1:
      return ((i * 31 + j * 7) % 100_000) / 10;
    case 2:
      return `20${String(10 + ((i + j) % 15))}-${String(1 + ((i + j) % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
    default:
      return (i + j) % 2 === 0;
  }
}

/** The first cell of row `i` in the wrapped set: one, two or three lines in 8 rem (#268). */
function wrappedText(i: number): string {
  return Array.from({ length: 1 + (i % 3) * 3 }, (_, k) => WORDS[(i + k) % WORDS.length]).join(' ');
}

/** The column that holds `wrappedText`, in the sets that have one. */
const WRAPPED_COLUMNS: Partial<Record<MeasureSizing, number>> = { wrapped: 0, phone: 1 };

/** The sizing of column `j` in the flexible set: the first is pinned, the others cycle. */
function flexibleSizing(j: number): Partial<WjGridColumn<MeasureRow>> {
  if (j === 0) {
    return { width: 12, pinned: 'start' };
  }
  switch (j % 5) {
    case 0:
      return { flex: 2 };
    case 1:
      return {};
    case 2:
      return { minWidth: 12 };
    case 3:
      return { maxWidth: 10 };
    default:
      return { width: 8 };
  }
}

/** The sizing of column `j` of `count` in the wide set (#267): no `hideBelow`, no `wrap`. */
function wideSizing(j: number, count: number): Partial<WjGridColumn<MeasureRow>> {
  return {
    width: 6 + (j % 7),
    pinned: widePin(j, count),
    rowHeader: j === 1 ? true : undefined,
  };
}

/** The first column of the wide set sticks at the start, the last at the end. */
function widePin(j: number, count: number): WjGridColumn<MeasureRow>['pinned'] {
  if (j === 0) {
    return 'start';
  }
  return j === count - 1 ? 'end' : undefined;
}

/** The sizing of column `j` of `count` for `sizing`. */
function sizingOf(
  sizing: MeasureSizing,
  j: number,
  count: number,
): Partial<WjGridColumn<MeasureRow>> {
  switch (sizing) {
    case 'flexible':
      // Every column stays, so the widths are shared at every grid width.
      return flexibleSizing(j);
    case 'wide':
      return wideSizing(j, count);
    case 'phone':
      return { width: 8, rowHeader: j === 0 || undefined, wrap: j === 1 || undefined };
    default:
      return {
        width: 8,
        wrap: sizing === 'wrapped' && j === 0 ? true : undefined,
        // Columns 2-9 hide below 50 rem (#259): a 1280 px window shows them, a 600 px one does not.
        hideBelow: j >= 1 && j <= 8 ? HIDE_BELOW : undefined,
      };
  }
}

/**
 * The leaf header row of the grid `host`, and its first data row (`cellOffsets`): a row of the
 * scrolled rowgroup, so the pinned rows of #270 are never counted as data rows.
 */
const LEAF_HEADER_ROW = '.header:not(.group-row)';
const DATA_ROW = '.sizer > [role=row]';

/** The first element of `host` that matches `selector`; a missing one is an error. */
function required(host: Element, selector: string, what: string): Element {
  const element = host.querySelector(selector);
  if (!element) {
    throw new Error(`GridMeasure: no ${what} (${selector})`);
  }
  return element;
}

/** Each cell of `row` by its `data-col`, in DOM order, from the row's start edge (RTL aware). */
function geometryByColumn(row: Element): Map<string, CellGeometry> {
  const isRtl = getComputedStyle(row).direction === 'rtl';
  const box = row.getBoundingClientRect();
  const cells = Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (cell) => {
    const rect = cell.getBoundingClientRect();
    const offset = isRtl ? box.right - rect.right : rect.left - box.left;
    return [cell.getAttribute('data-col') ?? '', { offset, width: rect.width }] as const;
  });
  if (cells.length === 0) {
    throw new Error('GridMeasure: a row without cells');
  }
  return new Map(cells);
}

/** The largest difference in px between two cells' offsets or widths. */
function gapBetween(a: CellGeometry, b: CellGeometry): number {
  return Math.max(Math.abs(a.offset - b.offset), Math.abs(a.width - b.width));
}

/**
 * A step function that scrolls `el` by `step` px along `axis` each call, reversing at either
 * end. The inline position runs from 0 to `scrollWidth − clientWidth`, signed negative in RTL.
 */
function bouncingScroll(el: HTMLElement, axis: 'block' | 'inline', step: number): () => void {
  const isInline = axis === 'inline';
  const sign = isInline && getComputedStyle(el).direction === 'rtl' ? -1 : 1;
  let direction = 1;
  return () => {
    const max = isInline ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
    const position = (isInline ? el.scrollLeft : el.scrollTop) * sign;
    let next = position + direction * step;
    if (next >= max) {
      direction = -1;
      next = max;
    } else if (next <= 0) {
      direction = 1;
      next = 0;
    }
    if (isInline) {
      el.scrollLeft = next * sign;
    } else {
      el.scrollTop = next;
    }
  };
}

/** A point in the viewport, in px. */
interface Point {
  x: number;
  y: number;
}

/**
 * Where `bandCoverage` samples the grid `host`: 1 px inside each inner edge of the band between
 * the stuck columns (or the host's client box), just below the header block and just above the
 * horizontal scrollbar.
 */
function bandProbes(host: HTMLElement): Point[] {
  const box = host.getBoundingClientRect();
  const left = box.left + host.clientLeft;
  const top = box.top + host.clientTop;
  const headerRow = required(host, LEAF_HEADER_ROW, 'leaf header row');
  const headerBottom = headerRow.getBoundingClientRect().bottom;
  const isRtl = getComputedStyle(host).direction === 'rtl';
  const stuck = (pin: string): DOMRect[] =>
    Array.from(host.querySelectorAll(`${LEAF_HEADER_ROW} [data-pin="${pin}"]`), (cell) =>
      cell.getBoundingClientRect(),
    );
  const bandLeft = Math.max(left, ...stuck(isRtl ? 'end' : 'start').map((rect) => rect.right));
  const bandRight = Math.min(
    left + host.clientWidth,
    ...stuck(isRtl ? 'start' : 'end').map((rect) => rect.left),
  );
  const heights = [headerBottom + 1, top + host.clientHeight - 1];
  return heights.flatMap((y) => [
    { x: bandLeft + 1, y },
    { x: bandRight - 1, y },
  ]);
}

/** Whether a grid cell is painted at `point` of the document of `host`. */
function isCovered(host: HTMLElement, point: Point): boolean {
  return (
    host.ownerDocument.elementFromPoint(point.x, point.y)?.closest('[data-wj-grid-cell]') != null
  );
}

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

/**
 * Resolves with `performance.now()` at a message posted from the next animation frame: the frame
 * has been painted, or is about to be, when the message runs (D4 of
 * docs/designs/wj-grid-271-performance-benchmark.md).
 */
export function afterPaint(): Promise<number> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve(performance.now());
      };
      channel.port2.postMessage(undefined);
    }),
  );
}

/** Collects garbage where Chromium runs with `--expose-gc` (D7); elsewhere does nothing. */
export function collectGarbage(): void {
  (globalThis as { gc?: () => void }).gc?.();
}

/** How many frames in a row may still render before `timeToRender` gives up (D4). */
const SETTLE_FRAMES = 10;

/** The long-animation-frame entry fields `scrollCost` reads; lib.dom does not type them yet. */
interface LongAnimationFrame extends PerformanceEntry {
  readonly blockingDuration: number;
}

const LONG_ANIMATION_FRAME = 'long-animation-frame';

/**
 * Calls `onFrame` once per animation frame for `durationMs` and returns the frame deltas without
 * the first one (as the spike of ADR-0007).
 */
async function frameDeltas(durationMs: number, onFrame: () => void): Promise<readonly number[]> {
  const deltas: number[] = [];
  let last = performance.now();
  const end = last + durationMs;
  while (performance.now() < end) {
    const now = await nextFrame();
    deltas.push(now - last);
    last = now;
    onFrame();
  }
  return deltas.slice(1);
}

/**
 * The performance harness of the data grid in the bench app (#258, #271): a generated data set,
 * the time to the first frame, and frame deltas while scrolling. Protocol and pass rule:
 * docs/designs/wj-grid-258-aria-keyboard-texts.md, Non-Functional Requirements.
 */
@Injectable({ providedIn: 'root' })
export class GridMeasure {
  generate(
    rows: number,
    cols: number,
    sizing: MeasureSizing = 'fixed',
  ): { rows: MeasureRow[]; columns: WjGridColumn<MeasureRow>[] } {
    const wrappedColumn = WRAPPED_COLUMNS[sizing];
    const columns = Array.from({ length: cols }, (_, j): WjGridColumn<MeasureRow> => ({
      id: `c${j}`,
      header: String(j + 1),
      type: j === wrappedColumn ? 'text' : TYPES[j % TYPES.length],
      value: (row) => row.cells[j],
      sortable: true,
      // The first column resizes, for the drag measurement (#261).
      resizable: j === 0 ? true : undefined,
      ...sizingOf(sizing, j, cols),
    }));
    const data = Array.from({ length: rows }, (_, i) => ({
      id: i,
      cells: Array.from({ length: cols }, (_, j) =>
        j === wrappedColumn ? wrappedText(i) : cell(i, j),
      ),
    }));
    return { rows: data, columns };
  }

  /**
   * The cells of the leaf header row of the grid `host`, and the largest gap in px between a
   * header cell and the cell of its column (`data-col`) in the first data row (#264): the numbers
   * compared with `develop`. Columns the data row does not render are skipped (#267).
   */
  cellOffsets(host: HTMLElement): ColumnAlignment {
    const header = geometryByColumn(required(host, LEAF_HEADER_ROW, 'leaf header row'));
    const body = geometryByColumn(required(host, DATA_ROW, 'data row'));
    const gaps = Array.from(header, ([column, cell]) => {
      const other = body.get(column);
      return other ? gapBetween(cell, other) : 0;
    });
    return { header: [...header.values()], maxGap: Math.max(0, ...gaps) };
  }

  /** The cells in the data rows of the grid `host` (#267). */
  dataCellCount(host: HTMLElement): number {
    return host.querySelectorAll(`${DATA_ROW} [data-wj-grid-cell]`).length;
  }

  /**
   * Milliseconds from `write()` to the settled end point (D4): the paint after the first render,
   * moved to each later frame that still rendered (a ResizeObserver, a measured row height), up
   * to the first frame without a render. Rejects when the grid keeps rendering for
   * `SETTLE_FRAMES` frames.
   */
  async timeToRender(write: () => void, injector: Injector): Promise<number> {
    let renders = 0;
    const counter = afterEveryRender(() => renders++, { injector });
    try {
      const start = performance.now();
      write();
      await new Promise<void>((resolve) => afterNextRender(() => resolve(), { injector }));
      let end = await afterPaint();
      for (let frame = 0; frame < SETTLE_FRAMES; frame++) {
        renders = 0;
        const time = await afterPaint();
        if (renders === 0) {
          return end - start;
        }
        end = time;
      }
      throw new Error('timeToRender: did not settle');
    } finally {
      counter.destroy();
    }
  }

  /**
   * Scrolls `el` by 50 px per animation frame along `axis` for `steps` frames, reversing at either
   * end, and returns what the long animation frames of the run cost (D4). Rejects where the
   * browser does not report long animation frames.
   */
  async scrollCost(el: HTMLElement, axis: 'block' | 'inline', steps: number): Promise<ScrollCost> {
    if (!PerformanceObserver.supportedEntryTypes.includes(LONG_ANIMATION_FRAME)) {
      throw new Error('long-animation-frame is not supported');
    }
    const entries: LongAnimationFrame[] = [];
    const observer = new PerformanceObserver((list) => {
      entries.push(...(list.getEntries() as LongAnimationFrame[]));
    });
    observer.observe({ type: LONG_ANIMATION_FRAME });
    const step = bouncingScroll(el, axis, 50);
    const start = performance.now();
    for (let i = 0; i < steps; i++) {
      await nextFrame();
      step();
    }
    const end = await afterPaint();
    entries.push(...(observer.takeRecords() as LongAnimationFrame[]));
    observer.disconnect();
    return {
      elapsedMs: end - start,
      steps,
      blockingMs: entries.reduce((sum, entry) => sum + entry.blockingDuration, 0),
      longestFrameMs: Math.max(0, ...entries.map((entry) => entry.duration)),
      longFrameCount: entries.length,
    };
  }

  /**
   * Scrolls `el` by `step` px per animation frame along `axis` for `durationMs` (by default 50 px
   * down and up for 4 s), reversing at either end, and returns the frame deltas without the first
   * one (as the spike of ADR-0007).
   */
  scrollFrames(el: HTMLElement, options: ScrollOptions = {}): Promise<readonly number[]> {
    const { axis = 'block', step = 50, durationMs = 4000 } = options;
    return frameDeltas(durationMs, bouncingScroll(el, axis, step));
  }

  /**
   * Scrolls the grid `host` sideways as `scrollFrames` does and returns the number of frames in
   * which a point at an inner edge of the band showed no cell (#267): before each step it samples
   * both edges, just below the header and just above the horizontal scrollbar. `host` must lie
   * within the viewport, where `elementFromPoint` finds elements.
   */
  async bandCoverage(host: HTMLElement, options: ScrollOptions = {}): Promise<number> {
    const { step = 50, durationMs = 4000 } = options;
    const probes = bandProbes(host);
    const scroll = bouncingScroll(host, 'inline', step);
    let uncovered = 0;
    await frameDeltas(durationMs, () => {
      const isFrameCovered = probes.every((point) => isCovered(host, point));
      if (!isFrameCovered) {
        uncovered++;
      }
      scroll();
    });
    return uncovered;
  }

  /**
   * Drags the resize handle `handle` (#261): a press at its centre, then one move per animation
   * frame, 4 px at a time, to 160 px towards the inline end and back, for `durationMs`, then a
   * release. Returns the frame deltas without the first one, as `scrollFrames`.
   */
  async dragFrames(handle: HTMLElement, durationMs = 4000): Promise<readonly number[]> {
    const rect = handle.getBoundingClientRect();
    const x0 = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const dir = getComputedStyle(handle).direction === 'rtl' ? -1 : 1;
    const send = (type: string, x: number): void => {
      handle.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          isPrimary: true,
          button: 0,
          pointerId: 1,
          pointerType: 'mouse',
          clientX: x,
          clientY: y,
        }),
      );
    };
    send('pointerdown', x0);
    let offset = 0;
    let step = 4;
    const deltas = await frameDeltas(durationMs, () => {
      offset += step;
      if (offset >= 160 || offset <= 0) {
        step = -step;
      }
      send('pointermove', x0 + dir * offset);
    });
    send('pointerup', x0 + dir * offset);
    return deltas;
  }

  /** A delta above 1.5 × the median counts as dropped, so the rule holds at 60 and at 120 Hz. */
  frameStats(deltas: readonly number[]): FrameStats {
    if (deltas.length === 0) {
      return { dropped: 0, mean: 0, p95: 0, max: 0 };
    }
    const sorted = [...deltas].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    return {
      dropped: deltas.filter((d) => d > median * 1.5).length / deltas.length,
      mean: deltas.reduce((sum, d) => sum + d, 0) / deltas.length,
      p95: sorted[Math.floor(sorted.length * 0.95)],
      max: sorted[sorted.length - 1],
    };
  }
}
