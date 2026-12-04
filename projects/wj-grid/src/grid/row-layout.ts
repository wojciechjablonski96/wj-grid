import { Signal, computed, linkedSignal } from '@angular/core';
import {
  RowOffsets,
  fixedOffsets,
  offsetRange,
  pageTarget,
  runningOffsets,
} from '../core/logic/row-offsets';
import { VisibleRange, visibleRange } from '../core/logic/visible-range';

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

/** How rows get their height (#268, D1): all the base height, or each its `rowMinHeight`. */
export type RowLayoutMode = 'fixed' | 'given';

/** A row's minimum height, in rem (D2). */
export type RowMinHeight<T> = (row: T) => number;

/** What {@link RowLayout} reads. Heights and positions are in rem. */
export interface RowLayoutInputs<T> {
  /** The rows in displayed order. */
  readonly items: Signal<readonly T[]>;
  /** The height of a row of the density. */
  readonly baseRowHeight: Signal<number>;
  readonly rowMinHeight: Signal<RowMinHeight<T> | undefined>;
  readonly scrollTop: Signal<number>;
  /** The height of the box that scrolls. */
  readonly viewportHeight: Signal<number>;
}

/** The values `rowMinHeight` returned, by row, for the function that returned them (D2). */
interface GivenValues<T> {
  readonly rowMinHeight: RowMinHeight<T> | undefined;
  readonly byRow: ReadonlyMap<T, number>;
}

/** A `rowMinHeight` value as the row's height: the base height when not finite or below it. */
export function givenHeight(value: number, base: number): number {
  return Number.isFinite(value) && value >= base ? value : base;
}

/**
 * Where each row sits (#268): the height and offset of each row, the height of all rows, the
 * rows in view and where a Page key lands. Fixed rows keep the arithmetic of one height, with no
 * array (D1, D12).
 */
export class RowLayout<T> {
  readonly mode = computed<RowLayoutMode>(() =>
    this.inputs.rowMinHeight() === undefined ? 'fixed' : 'given',
  );

  /**
   * What `rowMinHeight` returned for each row, kept while the function stays: a sort reorders
   * the rows without calling it again; new rows call it for themselves.
   */
  private readonly givenValues = linkedSignal<
    { items: readonly T[]; rowMinHeight: RowMinHeight<T> | undefined },
    GivenValues<T>
  >({
    source: () => ({ items: this.inputs.items(), rowMinHeight: this.inputs.rowMinHeight() }),
    computation: (source, previous) => valuesOf(source.items, source.rowMinHeight, previous?.value),
  });

  /** The offsets of the rows: a running sum of given heights, else the fixed arithmetic. */
  private readonly offsets = computed<RowOffsets>(() => {
    const items = this.inputs.items();
    const base = this.inputs.baseRowHeight();
    if (this.mode() === 'fixed') {
      return fixedOffsets(items.length, base);
    }
    const values = this.givenValues().byRow;
    return runningOffsets(items.map((row) => givenHeight(values.get(row)!, base)));
  });

  /** The height of all the rows. */
  readonly total = computed(() => {
    const offsets = this.offsets();
    return offsets.offsetOf(offsets.count);
  });

  /** The rows in view plus the overscan; equal by value, so a scroll within a row changes nothing. */
  readonly range = computed(() => this.rangeOf(this.offsets()), {
    equal: (a, b) => a.first === b.first && a.end === b.end,
  });

  constructor(private readonly inputs: RowLayoutInputs<T>) {}

  /** The top of row `index` (0-based, in displayed order). */
  offsetOf(index: number): number {
    return this.offsets().offsetOf(index);
  }

  /** The height of row `index` (0-based, in displayed order). */
  heightOf(index: number): number {
    const offsets = this.offsets();
    return offsets.offsetOf(index + 1) - offsets.offsetOf(index);
  }

  /** The logical row a Page key lands on from `row`, for a page of `page` rem (D11). */
  pageTarget(row: number, direction: 1 | -1, page: number): number {
    return pageTarget(this.offsets(), row, direction, page, this.inputs.baseRowHeight());
  }

  private rangeOf(offsets: RowOffsets): VisibleRange {
    const scrollTop = this.inputs.scrollTop();
    const viewport = this.inputs.viewportHeight();
    if (this.mode() === 'fixed') {
      return visibleRange(
        scrollTop,
        viewport,
        this.inputs.baseRowHeight(),
        offsets.count,
        OVERSCAN,
      );
    }
    return offsetRange(offsets, scrollTop, viewport, OVERSCAN);
  }
}

/** The value of each row, reusing the previous ones when the function is the same. */
function valuesOf<T>(
  items: readonly T[],
  rowMinHeight: RowMinHeight<T> | undefined,
  previous: GivenValues<T> | undefined,
): GivenValues<T> {
  if (rowMinHeight === undefined) {
    return { rowMinHeight, byRow: new Map() };
  }
  const kept = previous?.rowMinHeight === rowMinHeight ? previous.byRow : undefined;
  const byRow = new Map<T, number>();
  for (const row of items) {
    byRow.set(row, kept?.get(row) ?? rowMinHeight(row));
  }
  return { rowMinHeight, byRow };
}
