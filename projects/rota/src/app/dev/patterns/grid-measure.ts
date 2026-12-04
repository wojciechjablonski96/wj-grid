import { Injectable, Injector, afterNextRender } from '@angular/core';
import { WjGridColumn, WjGridColumnType } from '@wojciechjablonski/grid';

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
 * a `minWidth`, a `maxWidth`, a fixed width and a pinned first column), or all `width: 8` with a
 * first column that wraps text of one to three lines, so rows take their content's height (#268).
 */
export type MeasureSizing = 'fixed' | 'flexible' | 'wrapped';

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

/** Each cell of `row`, in DOM order, from the row's start edge (RTL aware). */
function geometryOf(row: Element): CellGeometry[] {
  const isRtl = getComputedStyle(row).direction === 'rtl';
  const box = row.getBoundingClientRect();
  return Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (cell) => {
    const rect = cell.getBoundingClientRect();
    return { offset: isRtl ? box.right - rect.right : rect.left - box.left, width: rect.width };
  });
}

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

/**
 * The performance harness of the data grid on the patterns page (#258): a generated data set, the
 * time to the first frame, and frame deltas while scrolling. Protocol and pass rule:
 * docs/designs/wj-grid-258-aria-keyboard-texts.md, Non-Functional Requirements.
 */
@Injectable({ providedIn: 'root' })
export class GridMeasure {
  generate(
    rows: number,
    cols: number,
    sizing: MeasureSizing = 'fixed',
  ): { rows: MeasureRow[]; columns: WjGridColumn<MeasureRow>[] } {
    const flexible = sizing === 'flexible';
    const wrapped = sizing === 'wrapped';
    const columns = Array.from({ length: cols }, (_, j): WjGridColumn<MeasureRow> => ({
      id: `c${j}`,
      header: String(j + 1),
      type: TYPES[j % TYPES.length],
      value: (row) => row.cells[j],
      ...(flexible ? flexibleSizing(j) : { width: 8 }),
      wrap: wrapped && j === 0 ? true : undefined,
      sortable: true,
      // The first column resizes, for the drag measurement (#261).
      resizable: j === 0 ? true : undefined,
      // Columns 2-9 hide below 50 rem (#259): a 1280 px window shows them, a 600 px one does not.
      // The flexible set keeps every column, so the widths are shared at every grid width.
      hideBelow: !flexible && j >= 1 && j <= 8 ? HIDE_BELOW : undefined,
    }));
    const data = Array.from({ length: rows }, (_, i) => ({
      id: i,
      cells: Array.from({ length: cols }, (_, j) =>
        wrapped && j === 0 ? wrappedText(i) : cell(i, j),
      ),
    }));
    return { rows: data, columns };
  }

  /**
   * The header cells of the grid `host`, and the largest gap in px between a header cell and the
   * body cell of its column in the first body row (#264): the numbers compared with `develop`.
   */
  cellOffsets(host: HTMLElement): ColumnAlignment {
    const headerRow = host.querySelector('.row.header');
    const bodyRow = host.querySelector('[aria-rowindex="2"]');
    const header = headerRow ? geometryOf(headerRow) : [];
    const body = bodyRow ? geometryOf(bodyRow) : [];
    const gaps = header.map((cell, index) => {
      const other = body[index];
      return other
        ? Math.max(Math.abs(cell.offset - other.offset), Math.abs(cell.width - other.width))
        : Infinity;
    });
    return { header, maxGap: Math.max(0, ...gaps) };
  }

  /** Milliseconds from `setRows()` to the first animation frame after the grid rendered them. */
  firstPaint(setRows: () => void, injector: Injector): Promise<number> {
    return new Promise((resolve) => {
      const start = performance.now();
      setRows();
      afterNextRender(() => requestAnimationFrame(() => resolve(performance.now() - start)), {
        injector,
      });
    });
  }

  /**
   * Scrolls `el` by 50 px per animation frame for `durationMs`, reversing at the top and the
   * bottom, and returns the frame deltas without the first one (as the spike of ADR-0007).
   */
  async scrollFrames(el: HTMLElement, durationMs = 4000): Promise<readonly number[]> {
    const deltas: number[] = [];
    let last = performance.now();
    const end = last + durationMs;
    let direction = 1;
    while (performance.now() < end) {
      const now = await nextFrame();
      deltas.push(now - last);
      last = now;
      const max = el.scrollHeight - el.clientHeight;
      let next = el.scrollTop + direction * 50;
      if (next >= max) {
        direction = -1;
        next = max;
      } else if (next <= 0) {
        direction = 1;
        next = 0;
      }
      el.scrollTop = next;
    }
    return deltas.slice(1);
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
    const deltas: number[] = [];
    let last = performance.now();
    const end = last + durationMs;
    let offset = 0;
    let step = 4;
    while (performance.now() < end) {
      const now = await nextFrame();
      deltas.push(now - last);
      last = now;
      offset += step;
      if (offset >= 160 || offset <= 0) {
        step = -step;
      }
      send('pointermove', x0 + dir * offset);
    }
    send('pointerup', x0 + dir * offset);
    return deltas.slice(1);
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
