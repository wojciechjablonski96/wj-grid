import { GroupFooter } from './group-footer';
import { type DataItem, GroupRow } from './group-rows';

/** Where the group rows are in a list of rows, and what each has under it (#285, D14). */
export interface GroupSpans<T> {
  /** The group rows of the list, in its order. */
  readonly groups: readonly GroupRow<T>[];
  /** For each of them, its index and the index after its last row. */
  readonly spans: ReadonlyMap<GroupRow<T>, GroupSpan>;
}

export interface GroupSpan {
  readonly start: number;
  readonly end: number;
}

/** A group row that stays in view while its rows scroll. */
export interface StuckGroup<T> {
  readonly group: GroupRow<T>;
  /** The index of its row. */
  readonly index: number;
  /** Its distance from the top of the data rows in view, in rem; the next group pushes it up. */
  readonly top: number;
}

/** What {@link stuckGroupsAt} reads of the rows; heights and offsets are in rem. */
export interface StuckRows<T> {
  readonly groupSpans: GroupSpans<T>;
  offsetOf(index: number): number;
  indexAt(top: number): number;
}

/** A browser rounds the scroll position to its pixels: a row less than one above is in view, in rem. */
const ROUNDING = 0.0625;

export function groupSpansOf<T>(items: readonly DataItem<T>[]): GroupSpans<T> {
  const groups: GroupRow<T>[] = [];
  const spans = new Map<GroupRow<T>, GroupSpan>();
  const around: { group: GroupRow<T>; start: number }[] = [];
  const endFrom = (level: number, end: number): void => {
    while (around.length > 0 && around[around.length - 1].group.level >= level) {
      const { group, start } = around.pop()!;
      spans.set(group, { start, end });
    }
  };
  items.forEach((item, index) => {
    if (item instanceof GroupRow) {
      endFrom(item.level, index);
      groups.push(item);
      around.push({ group: item, start: index });
    } else if (item instanceof GroupFooter) {
      endFrom(item.group.level + 1, index);
    }
  });
  endFrom(1, items.length);
  return { groups, spans };
}

/**
 * The groups whose own row is above the view while some of their rows are in it, the outermost
 * first, at most `most`; each takes `height`.
 */
export function stuckGroupsAt<T>(
  rows: StuckRows<T>,
  scrollTop: number,
  { height, most }: { readonly height: number; readonly most: number },
): readonly StuckGroup<T>[] {
  const { spans } = rows.groupSpans;
  const stuck: StuckGroup<T>[] = [];
  for (let place = 0; place < most; place++) {
    const line = scrollTop + place * height;
    const chain = groupsAround(rows.groupSpans, rows.indexAt(line));
    const group = chain[place];
    const isInLast = place === 0 || chain[place - 1] === stuck[place - 1].group;
    if (group === undefined || !isInLast) {
      break;
    }
    const { start, end } = spans.get(group)!;
    const isClosed = end === start + 1;
    if (isClosed || rows.offsetOf(start) >= line - ROUNDING) {
      break;
    }
    const left = rows.offsetOf(end) - line;
    stuck.push({ group, index: start, top: place * height + Math.min(0, left - height) });
  }
  return stuck;
}

/** The groups that the row at `index` is in, or is the row of, the outermost first. */
function groupsAround<T>({ groups, spans }: GroupSpans<T>, index: number): readonly GroupRow<T>[] {
  const chain: GroupRow<T>[] = [];
  let group: GroupRow<T> | null = lastUpTo(groups, spans, index);
  while (group !== null) {
    const span = spans.get(group);
    // On a page that starts inside a group, that group has no row.
    if (span && index < span.end) {
      chain.unshift(group);
    }
    group = group.parent;
  }
  return chain;
}

/** The last group whose row is at `index` or before, by halving. */
function lastUpTo<T>(
  groups: readonly GroupRow<T>[],
  spans: ReadonlyMap<GroupRow<T>, GroupSpan>,
  index: number,
): GroupRow<T> | null {
  let low = 0;
  let high = groups.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (spans.get(groups[middle])!.start <= index) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return groups[low - 1] ?? null;
}
