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
 * that is the same object and next to a row it was next to; then any that is the same object. When
 * each is another object, the first that the same row still follows, by key, or the only row in
 * view. `null` when there is none.
 */
export function keptRow(old: KeyedItems, next: KeyedItems, inView: RowsInView): KeptRow | null {
  const same = keptRows(old.items, next.items, inView);
  const inPlace = same.find((row) => follows(old, next, row) || isFollowed(old, next, row));
  if (inPlace ?? same[0]) {
    return inPlace ?? same[0];
  }
  const byKey = keptRows(old.keys, next.keys, inView);
  const isOnlyRow = inView.end - inView.first === 1;
  return byKey.find((row) => isOnlyRow || isFollowed(old, next, row)) ?? null;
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

function follows(old: KeyedItems, next: KeyedItems, { before, now }: KeptRow): boolean {
  return before > 0 && now > 0 && old.keys[before - 1] === next.keys[now - 1];
}

function isFollowed(old: KeyedItems, next: KeyedItems, { before, now }: KeptRow): boolean {
  const isLast = before + 1 >= old.keys.length || now + 1 >= next.keys.length;
  return !isLast && old.keys[before + 1] === next.keys[now + 1];
}
