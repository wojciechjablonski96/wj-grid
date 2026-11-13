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
  ): { rows: MeasureRow[]; columns: WjGridColumn<MeasureRow>[] } {
    const columns = Array.from({ length: cols }, (_, j): WjGridColumn<MeasureRow> => ({
      id: `c${j}`,
      header: String(j + 1),
      type: TYPES[j % TYPES.length],
      value: (row) => row.cells[j],
      width: 8,
      sortable: true,
      // The first column resizes, for the drag measurement (#261).
      resizable: j === 0 ? true : undefined,
      // Columns 2-9 hide below 50 rem (#259): a 1280 px window shows them, a 600 px one does not.
      hideBelow: j >= 1 && j <= 8 ? HIDE_BELOW : undefined,
    }));
    const data = Array.from({ length: rows }, (_, i) => ({
      id: i,
      cells: Array.from({ length: cols }, (_, j) => cell(i, j)),
    }));
    return { rows: data, columns };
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
