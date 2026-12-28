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
 * The row that stays where the user sees it when the app changes its rows (#282, D4): the first in
 * view that is next to a row it was next to. A row that was changed and sorted elsewhere would take
 * the view along, so a row that is another object now counts only when the app made them all again,
 * and the same row must still follow it. A group row is made again when its rows change, and
 * counts as the same: a group that opens stays where it is when its rows come (#785, D4). When
 * there is none, it is the first that is the same object, or the only row in view. `null` when
 * that is gone too.
 */
export function keptRow(old: KeyedItems, next: KeyedItems, inView: RowsInView): KeptRow | null {
  const rows = rowsStillThere(old, next, inView);
  const sameObject = rows.find(({ before, now }) => old.items[before] === next.items[now]);
  const inPlace = rows.find((row) => {
    const { before, now } = row;
    const item = next.items[now];
    return item === old.items[before] || item instanceof GroupRow
      ? isFollowed(old, next, row) || follows(old, next, row)
      : !sameObject && isFollowed(old, next, row);
  });
  const onlyRow = inView.end - inView.first === 1 ? rows[0] : null;
  return inPlace ?? sameObject ?? onlyRow ?? null;
}

/** The rows in view that are there before and after: the same object, else the one with its key. */
function rowsStillThere(old: KeyedItems, next: KeyedItems, { first, end }: RowsInView): KeptRow[] {
  return old.items
    .slice(first, end)
    .map((item, index) => {
      const before = first + index;
      const same = next.items.indexOf(item);
      return { before, now: same < 0 ? next.keys.indexOf(old.keys[before]) : same };
    })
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
