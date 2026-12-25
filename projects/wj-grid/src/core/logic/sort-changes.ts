import { CompareIndexes, KeyedRows, compareKeyed, sortedOrder } from './sort-rows';

/** Above this part of the rows, a whole sort is as good. */
const MAX_CHANGED_PART = 0.1;

/** Rows with their keys, and their indexes in sorted order. */
export interface OrderedRows<T> {
  readonly source: KeyedRows<T>;
  readonly order: readonly number[];
}

/**
 * The sorted order of `next`, always that of `sortedOrder` (#282, D2). When few rows differ from
 * `previous`, the others keep their order and only those are put at their place.
 */
export function orderAfter<T>(
  next: KeyedRows<T>,
  previous: OrderedRows<T> | undefined,
): readonly number[] {
  const kept = previous && isSameSort(next, previous.source) ? keptIndexes(next, previous) : null;
  if (kept === null) {
    return sortedOrder(next);
  }
  const isKept = new Uint8Array(next.rows.length);
  kept.forEach((index) => (isKept[index] = 1));
  const compare = compareKeyed(next);
  const changed = next.rows.map((_, index) => index).filter((index) => isKept[index] === 0);
  return merge(kept, changed.sort(compare), compare);
}

/** The same columns, which are new when a column, the locale or a text is another. */
function isSameSort<T>(next: KeyedRows<T>, previous: KeyedRows<T>): boolean {
  return (
    next.specs.length === previous.specs.length &&
    next.specs.every(({ column, direction }, k) => {
      const before = previous.specs[k];
      return !column.isCustom && column === before.column && direction === before.direction;
    })
  );
}

/**
 * The indexes in `next` of the rows that did not change, in sorted order; `null` when too many did,
 * a row is there twice, or they are in another order, which rows with equal keys follow.
 */
function keptIndexes<T>(next: KeyedRows<T>, previous: OrderedRows<T>): number[] | null {
  const { source, order } = previous;
  const indexOf = new Map(next.rows.map((row, index) => [row, index]));
  if (indexOf.size < next.rows.length) {
    return null;
  }
  const nextIndexes = new Int32Array(source.rows.length).fill(-1);
  let count = 0;
  let last = -1;
  for (let index = 0; index < source.rows.length; index++) {
    const nextIndex = indexOf.get(source.rows[index]);
    if (nextIndex === undefined || !hasSameKeys(next, nextIndex, source, index)) {
      continue;
    }
    if (nextIndex <= last) {
      return null;
    }
    last = nextIndex;
    nextIndexes[index] = nextIndex;
    count++;
  }
  const changedCount = Math.max(next.rows.length, source.rows.length) - count;
  return changedCount > next.rows.length * MAX_CHANGED_PART
    ? null
    : order.map((index) => nextIndexes[index]).filter((index) => index >= 0);
}

function hasSameKeys<T>(a: KeyedRows<T>, i: number, b: KeyedRows<T>, j: number): boolean {
  return a.keys.every((keys, k) => Object.is(keys[i], b.keys[k][j]));
}

/** Two sorted lists as one; `few` finds its places in `many` by a binary search. */
function merge(many: readonly number[], few: readonly number[], compare: CompareIndexes): number[] {
  const merged: number[] = [];
  let from = 0;
  for (const index of few) {
    const place = placeOf(index, many, from, compare);
    for (; from < place; from++) {
      merged.push(many[from]);
    }
    merged.push(index);
  }
  for (; from < many.length; from++) {
    merged.push(many[from]);
  }
  return merged;
}

/** Where `index` goes in `sorted`, from `from` on. */
function placeOf(
  index: number,
  sorted: readonly number[],
  from: number,
  compare: CompareIndexes,
): number {
  let low = from;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (compare(sorted[middle], index) < 0) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
