import { GroupRow } from './group-rows';

/** Rows as a render draws them, with their keys. */
export interface KeyedItems {
  readonly items: readonly unknown[];
  readonly keys: readonly unknown[];
}

/** Where a row was, and where it is now. */
export interface KeptRow {
  readonly before: number;
  readonly now: number;
}

/** The rows in view: from `first` to before `end`. */
export interface RowsInView {
  readonly first: number;
  readonly end: number;
}

/**
 * The row that stays where the user sees it when the app changes its rows (#282, D4), of the rows
 * in view. A row that was sorted elsewhere would take the view along, so the first choice is a row
 * that is the same object and next to a row it was next to; then any that is the same object. A
 * group row is made again when its rows change, so it is the same by its key: a group that opens
 * stays where it is when its rows come (#785, D4). When each is another object, the first that the
 * same row still follows, by key, or the only row in view. `null` when there is none.
 */
export function keptRow(old: KeyedItems, next: KeyedItems, inView: RowsInView): KeptRow | null {
  const same = keptRows(old.items.map(identityOf), next.items.map(identityOf), inView);
  const inPlace = same.find((row) => follows(old, next, row) || isFollowed(old, next, row));
  if (inPlace ?? same[0]) {
    return inPlace ?? same[0];
  }
  const byKey = keptRows(old.keys, next.keys, inView);
  const isOnlyRow = inView.end - inView.first === 1;
  return byKey.find((row) => isOnlyRow || isFollowed(old, next, row)) ?? null;
}

function identityOf(item: unknown): unknown {
  return item instanceof GroupRow ? item.key : item;
}

/** The rows in view that are still there, by object or by key. */
function keptRows(
  old: readonly unknown[],
  next: readonly unknown[],
  { first, end }: RowsInView,
): KeptRow[] {
  return old
    .slice(first, end)
    .map((row, index) => ({ before: first + index, now: next.indexOf(row) }))
    .filter(({ now }) => now >= 0);
}

/** Whether the same row is before it, or it is the first one still. */
function follows(old: KeyedItems, next: KeyedItems, { before, now }: KeptRow): boolean {
  const isFirst = before === 0 && now === 0;
  return isFirst || (before > 0 && now > 0 && old.keys[before - 1] === next.keys[now - 1]);
}

function isFollowed(old: KeyedItems, next: KeyedItems, { before, now }: KeptRow): boolean {
  const isLast = before + 1 >= old.keys.length || now + 1 >= next.keys.length;
  return !isLast && old.keys[before + 1] === next.keys[now + 1];
}
