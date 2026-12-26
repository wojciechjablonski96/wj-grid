import { Signal, computed, linkedSignal } from '@angular/core';
import {
  RowOffsets,
  RunningOffsets,
  fixedOffsets,
  offsetRange,
  pageTarget,
  rowAt,
  runningOffsets,
} from '../core/logic/row-offsets';
import { VisibleRange, visibleRange } from '../core/logic/visible-range';
import { type DataItem, appRowsOf, isAppRow } from '../core/logic/group-rows';
import type { WjGridLayout } from '../core/model/wj-grid-card';

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

/**
 * How rows get their height (#268, D1): all the base height, each its `rowMinHeight`, or each
 * the height its content takes, measured, at least its minimum.
 */
export type RowLayoutMode = 'fixed' | 'given' | 'content';

/** A row's minimum height, in rem (D2). */
export type RowMinHeight<T> = (row: T) => number;

/** What {@link RowLayout} reads. Heights and positions are in rem. */
export interface RowLayoutInputs<T> {
  /** The rows in displayed order, group rows among them (#285). */
  readonly items: Signal<readonly DataItem<T>[]>;
  /** The pinned rows, top then bottom: they take their `rowMinHeight` too (#270, § 4). */
  readonly pinnedItems: Signal<readonly T[]>;
  /** The key of each row, in displayed order: measured heights are kept by key (D7). */
  readonly keys: Signal<readonly unknown[]>;
  /** Whether a shown column wraps its text, so rows take the height of their content (D1). */
  readonly contentSized: Signal<boolean>;
  /** A table, or cards, which always take the height of their content (#328, D6). */
  readonly layout: Signal<WjGridLayout>;
  /** The height of a table row of the density: another density measures every row again. */
  readonly baseRowHeight: Signal<number>;
  /** The base height of a row in this layout: the density's, or the least height of a card. */
  readonly rowBase: Signal<number>;
  /** The height a card is taken to have before any card is measured. */
  readonly cardGuess: Signal<number>;
  readonly rowMinHeight: Signal<RowMinHeight<T> | undefined>;
  readonly scrollTop: Signal<number>;
  /** The height of the box that scrolls. */
  readonly viewportHeight: Signal<number>;
  /** Whether the grid is as tall as its rows, so every row is rendered (D9). */
  readonly growWithRows: Signal<boolean>;
}

/** The values `rowMinHeight` returned, by row, for the function that returned them (D2). */
interface GivenValues<T> {
  readonly rowMinHeight: RowMinHeight<T> | undefined;
  readonly byRow: ReadonlyMap<T, number>;
}

/** What makes measured heights comparable: they are cleared when one of these changes (D7). */
interface MeasureEpoch {
  readonly content: boolean;
  readonly base: number;
  readonly layout: WjGridLayout;
}

/** What the measured heights are kept for. */
interface MeasureSource extends MeasureEpoch {
  readonly keys: readonly unknown[];
}

/** The measured heights by row key, and the height taken for a card not measured yet. */
interface MeasuredHeights {
  readonly heights: Map<unknown, number>;
  /** The mean of the first cards measured in the epoch; null before them (#328, D6). */
  estimate: number | null;
}

/** No keys: outside the content mode they are never read, so a fixed grid does no O(n) work. */
const NO_KEYS: readonly unknown[] = [];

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
  readonly mode = computed<RowLayoutMode>(() => {
    if (this.isCards() || this.inputs.contentSized()) {
      return 'content';
    }
    return this.inputs.rowMinHeight() === undefined ? 'fixed' : 'given';
  });

  /**
   * What `rowMinHeight` returned for each row, kept while the function stays: a sort reorders
   * the rows without calling it again; new rows call it for themselves.
   */
  private readonly givenValues = linkedSignal<
    { items: readonly DataItem<T>[]; rowMinHeight: RowMinHeight<T> | undefined },
    GivenValues<T>
  >({
    source: () => ({ items: this.inputs.items(), rowMinHeight: this.inputs.rowMinHeight() }),
    computation: (source, previous) => valuesOf(source.items, source.rowMinHeight, previous?.value),
  });

  /** What `rowMinHeight` returned for each pinned row, kept as for the data rows (#270). */
  private readonly pinnedValues = linkedSignal<
    { items: readonly T[]; rowMinHeight: RowMinHeight<T> | undefined },
    GivenValues<T>
  >({
    source: () => ({ items: this.inputs.pinnedItems(), rowMinHeight: this.inputs.rowMinHeight() }),
    computation: (source, previous) => valuesOf(source.items, source.rowMinHeight, previous?.value),
  });

  /**
   * The least height of each pinned row, in rem: its `rowMinHeight` value, else the base height.
   * A pinned row grows with its content above it (#270, § 5).
   */
  readonly pinnedMinHeights = computed<ReadonlyMap<T, number>>(() => {
    const base = this.inputs.rowBase();
    const byRow = this.pinnedValues().byRow;
    return new Map(
      this.inputs.pinnedItems().map((item) => [item, givenHeight(byRow.get(item) ?? base, base)]),
    );
  });

  /**
   * The measured height of each row by key, in rem (D7). Kept across a sort and new rows; keys no
   * longer shown are pruned; cleared outside the content mode and when an epoch starts.
   * `measured` adds to it in place, without a new value: the offsets it would rebuild are
   * updated in part instead (D12).
   */
  private readonly measuredHeights = linkedSignal<MeasureSource, MeasuredHeights>({
    source: () => {
      const epoch = this.epochSource();
      return { ...epoch, keys: epoch.content ? this.inputs.keys() : NO_KEYS };
    },
    computation: (source, previous) => keptHeights(source, previous),
  });

  /**
   * Counts the epochs (#328, D6): one starts when the layout, the density or the content mode
   * changes, so heights measured before it no longer hold. New rows never start one.
   */
  readonly epoch = linkedSignal<MeasureEpoch, number>({
    source: () => this.epochSource(),
    computation: (source, previous) => {
      if (previous === undefined) {
        return 0;
      }
      return isSameEpoch(source, previous.source) ? previous.value : previous.value + 1;
    },
  }).asReadonly();

  /** The index of each row by key, in the content mode only. */
  private readonly indexByKey = computed(() => {
    const keys = this.mode() === 'content' ? this.inputs.keys() : NO_KEYS;
    return new Map(keys.map((key, index) => [key, index]));
  });

  /**
   * The offsets of the rows: the fixed arithmetic, else a running sum of given or measured
   * heights. Writable, so a measure replaces them in part (D12); rebuilt when an input changes.
   * Outside the fixed mode they are always running offsets.
   */
  private readonly offsets = linkedSignal<RowOffsets | RunningOffsets>(() => this.allOffsets());

  /** The offsets of the rows as a value that never changes, to compare two layouts (#328, D12). */
  readonly rowOffsets: Signal<RowOffsets> = this.offsets.asReadonly();

  /** The height of all the rows. */
  readonly total = computed(() => {
    const offsets = this.offsets();
    return offsets.offsetOf(offsets.count);
  });

  /**
   * The rows in view plus the overscan, or every row when the grid grows with them (D9); equal
   * by value, so a scroll within a row changes nothing.
   */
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

  /** The index of the row with this key, in the content mode only; undefined when not shown. */
  indexOfKey(key: unknown): number | undefined {
    return this.indexByKey().get(key);
  }

  /** The row whose top is at or above `top`: the row at that height. */
  indexAt(top: number): number {
    return rowAt(this.offsets(), top);
  }

  /**
   * The least height of row `index`: its `rowMinHeight` value, else the base height, which a group
   * row has too (#285).
   */
  minHeightOf(index: number): number {
    const base = this.inputs.rowBase();
    const row = this.inputs.items()[index];
    const value = isAppRow(row) ? this.givenValues().byRow.get(row) : undefined;
    return value === undefined ? base : givenHeight(value, base);
  }

  /**
   * Takes the measured heights of rows by key, in rem (D6, D7); a row is never shorter than its
   * minimum. Returns whether a row moved, so the caller keeps the anchor in place (D8). Does
   * nothing outside the content mode. The first cards measured give the height taken for the
   * others, so every row is placed again (#328, D6).
   */
  measured(heights: ReadonlyMap<unknown, number>): boolean {
    const current = this.offsets();
    if (this.mode() !== 'content' || !('withHeights' in current)) {
      return false;
    }
    const cache = this.measuredHeights();
    const found = this.takeHeights(heights, cache);
    if (this.isCards() && cache.estimate === null && found.size > 0) {
      // A group's card is short: it says nothing of the others.
      const cards = [...found].filter(([index]) => isAppRow(this.inputs.items()[index]));
      if (cards.length > 0) {
        cache.estimate = meanOf(cards.map(([, height]) => height));
        this.offsets.set(this.allOffsets());
        return true;
      }
    }
    const changes = new Map(
      [...found].filter(([index, height]) => height !== this.heightOf(index)),
    );
    if (changes.size > 0) {
      this.offsets.set(current.withHeights(changes));
    }
    return changes.size > 0;
  }

  /** Keeps the heights of the rows shown; returns them by index, never below the minimum. */
  private takeHeights(
    heights: ReadonlyMap<unknown, number>,
    cache: MeasuredHeights,
  ): Map<number, number> {
    const found = new Map<number, number>();
    for (const [key, height] of heights) {
      const index = this.indexOfKey(key);
      if (index !== undefined) {
        cache.heights.set(key, height);
        found.set(index, Math.max(this.minHeightOf(index), height));
      }
    }
    return found;
  }

  /** The logical row a Page key lands on from `row`, for a page of `page` rem (D11). */
  pageTarget(row: number, direction: 1 | -1, page: number): number {
    return pageTarget(this.offsets(), row, direction, page, this.inputs.rowBase());
  }

  private isCards(): boolean {
    return this.inputs.layout() === 'cards';
  }

  private epochSource(): MeasureEpoch {
    return {
      content: this.mode() === 'content',
      base: this.inputs.baseRowHeight(),
      layout: this.inputs.layout(),
    };
  }

  private allOffsets(): RowOffsets | RunningOffsets {
    const items = this.inputs.items();
    const mode = this.mode();
    // Read in every mode, so the heights see the content mode end and are cleared (D7); outside
    // it they read no keys.
    const measured = this.measuredHeights();
    if (mode === 'fixed') {
      return fixedOffsets(items.length, this.inputs.rowBase());
    }
    if (mode === 'given') {
      return runningOffsets(items.map((_, index) => this.minHeightOf(index)));
    }
    const keys = this.inputs.keys();
    const unmeasured = this.unmeasuredHeight(measured);
    return runningOffsets(
      items.map((item, index) => {
        const guess = isAppRow(item) ? unmeasured : 0;
        return Math.max(this.minHeightOf(index), measured.heights.get(keys[index]) ?? guess);
      }),
    );
  }

  /**
   * The height taken for a row not measured yet: a table row's minimum is close enough (D7), a
   * card is several times its own (#328, D6).
   */
  private unmeasuredHeight(measured: MeasuredHeights): number {
    return this.isCards() ? (measured.estimate ?? this.inputs.cardGuess()) : 0;
  }

  private rangeOf(offsets: RowOffsets): VisibleRange {
    if (this.inputs.growWithRows()) {
      return { first: 0, end: offsets.count };
    }
    const scrollTop = this.inputs.scrollTop();
    const viewport = this.inputs.viewportHeight();
    if (this.mode() === 'fixed') {
      return visibleRange(scrollTop, viewport, this.inputs.rowBase(), offsets.count, OVERSCAN);
    }
    return offsetRange(offsets, scrollTop, viewport, OVERSCAN);
  }
}

/**
 * The measured heights still valid for `source`: those of rows still shown, none in a new epoch.
 * The estimate lasts the whole epoch, whatever rows come and go (#328, D6).
 */
function keptHeights(
  source: MeasureSource,
  previous: { source: MeasureSource; value: MeasuredHeights } | undefined,
): MeasuredHeights {
  const heights = new Map<unknown, number>();
  if (!source.content || !previous || !isSameEpoch(source, previous.source)) {
    return { heights, estimate: null };
  }
  for (const key of source.keys) {
    const height = previous.value.heights.get(key);
    if (height !== undefined) {
      heights.set(key, height);
    }
  }
  return { heights, estimate: previous.value.estimate };
}

function isSameEpoch(a: MeasureEpoch, b: MeasureEpoch): boolean {
  return a.content === b.content && a.base === b.base && a.layout === b.layout;
}

function meanOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The value of each row, reusing the previous ones when the function is the same. */
function valuesOf<T>(
  items: readonly DataItem<T>[],
  rowMinHeight: RowMinHeight<T> | undefined,
  previous: GivenValues<T> | undefined,
): GivenValues<T> {
  if (rowMinHeight === undefined) {
    return { rowMinHeight, byRow: new Map() };
  }
  const kept = previous?.rowMinHeight === rowMinHeight ? previous.byRow : undefined;
  const byRow = new Map<T, number>();
  for (const row of appRowsOf(items)) {
    byRow.set(row, kept?.get(row) ?? rowMinHeight(row));
  }
  return { rowMinHeight, byRow };
}
