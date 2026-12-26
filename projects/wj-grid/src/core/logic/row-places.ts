/** Where moved rows would go: next to a row that stays (#289, D5). */
export interface RowPlace {
  /** How it is drawn: a line above or below a displayed row, or around a closed group. */
  readonly kind: 'before' | 'after' | 'inside';
  /** The key of that displayed row. */
  readonly key: unknown;
  /** The row they go next to; `null` for where the held row is, in a group that keeps no other. */
  readonly anchorKey: unknown;
  readonly side: 'before' | 'after';
  /** The group they go to; `null` without groups. */
  readonly group: unknown;
}

/** A displayed row of the page. */
export interface PlaceRow {
  readonly key: unknown;
  /** One of the app, one of an open group, one of a closed group, or the totals of a group. */
  readonly kind: 'row' | 'group' | 'closed' | 'footer';
  /** The innermost group of a row, or the group a group row is of; `null` without groups. */
  readonly group: unknown;
  /** How deep a group is, from 1; 0 for a row of the app. */
  readonly level: number;
}

/** The rows of the page, and those that move. */
export interface RowsToPlace {
  /** In display order. */
  readonly rows: readonly PlaceRow[];
  readonly moved: ReadonlySet<unknown>;
  /** The key of the row whose handle started the move. */
  readonly held: unknown;
  /** The last row that stays in a group the moved rows may go to; `null` when they may not. */
  anchorIn(group: unknown): unknown;
}

/** The places of a page, top to bottom, and the one the held row is at. */
export interface RowPlaces {
  readonly places: readonly RowPlace[];
  readonly start: number;
  /** For each displayed row the place on its upper side, and on its lower one; -1 without any. */
  readonly upper: readonly number[];
  readonly lower: readonly number[];
}

/**
 * Every place of the page as if the moved rows were not there; `null` when there is none but where
 * the held row is, or when that is not there. With rows that a filter hides in between, the moved
 * ones go next to the row they were seen to reach: going down that above the place, going up that
 * below.
 */
export function rowPlaces(input: RowsToPlace): RowPlaces | null {
  const { rows, held } = input;
  const heldAt = rows.findIndex(({ key }) => key === held);
  if (heldAt < 0) {
    return null;
  }
  const list = new PlaceList(input, heldAt);
  let at = 0;
  while (at < rows.length) {
    at = rows[at].kind === 'row' ? list.addRows(at) : list.addGroupRow(at);
  }
  return list.places.length === 1 && list.places[0].anchorKey === null ? null : list;
}

/** Whether the moved rows are together already, with the place at `index` where they are. */
export function isAtHome(
  { rows, moved }: Pick<RowsToPlace, 'rows' | 'moved'>,
  { places, upper }: RowPlaces,
  index: number,
): boolean {
  if (places[index].anchorKey === null) {
    return true;
  }
  const first = rows.findIndex(({ key }) => moved.has(key));
  const together = rows.slice(first, first + moved.size);
  // Fewer when some are in a closed group: those are not there yet.
  const isTogether = together.length === moved.size && together.every(({ key }) => moved.has(key));
  return isTogether && upper[first] === index;
}

/** The places as they are found, from the first row to the last. */
class PlaceList implements RowPlaces {
  readonly places: RowPlace[] = [];
  readonly upper: number[] = [];
  readonly lower: number[] = [];
  start = -1;

  /** The rows of the open groups that no place was found in yet, the outermost first. */
  private openGroups: number[] = [];

  /** By level, how many places there were when the group at hand began. */
  private readonly before: number[] = [];

  constructor(
    private readonly input: RowsToPlace,
    private readonly heldAt: number,
  ) {}

  /** The row of a group; returns the next displayed row. */
  addGroupRow(at: number): number {
    const { kind, level } = this.input.rows[at];
    this.openGroups = this.openGroups.filter((open) => this.input.rows[open].level < level);
    if (kind === 'footer') {
      // The last place of the group; one cut by the page began before it.
      const isAny = this.places.length > (this.before[level] ?? 0);
      const last = isAny ? this.places.length - 1 : -1;
      this.point(at, last, last);
      return at + 1;
    }
    this.before[level] = this.places.length;
    this.point(at, -1, -1);
    if (kind === 'group') {
      this.openGroups.push(at);
    } else {
      this.addClosedGroup(at);
    }
    return at + 1;
  }

  private addClosedGroup(at: number): void {
    const { key, group } = this.input.rows[at];
    const anchorKey = this.input.anchorIn(group);
    if (anchorKey !== null) {
      const index = this.places.length;
      this.places.push({ kind: 'inside', key, anchorKey, side: 'after', group });
      this.point(at, index, index);
      this.pointOpenGroups(index);
    }
  }

  /** The rows of a group, or all of them without groups; returns the next displayed row. */
  addRows(from: number): number {
    const { rows, moved } = this.input;
    const { group } = rows[from];
    let to = from + 1;
    while (to < rows.length && rows[to].kind === 'row' && rows[to].group === group) {
      to++;
    }
    const keys = rows.slice(from, to).map(({ key }) => key);
    const staying = keys.filter((key) => !moved.has(key));
    const isPlace = staying.length > 0 && (group === null || this.input.anchorIn(group) !== null);
    if (isPlace) {
      this.addPlaces(from, keys, staying);
    } else {
      this.addHome(from, to);
    }
    return to;
  }

  /** A place before each row that stays, and one after the last. */
  private addPlaces(from: number, keys: readonly unknown[], staying: readonly unknown[]): void {
    const { moved, rows } = this.input;
    const { group } = rows[from];
    const base = this.places.length;
    const above = keys.slice(0, Math.max(this.heldAt - from, 0)).filter((key) => !moved.has(key));
    const isHeldHere = this.heldAt >= from && this.heldAt < from + keys.length;
    for (let gap = 0; gap <= staying.length; gap++) {
      const isDownwards = gap > above.length || (isHeldHere && gap === above.length);
      const isAfter = gap > 0 && (isDownwards || gap === staying.length);
      const side = isAfter ? 'after' : 'before';
      const key = isAfter ? staying[gap - 1] : staying[gap];
      this.places.push({ kind: side, key, anchorKey: key, side, group });
    }
    if (isHeldHere) {
      this.start = base + above.length;
    }
    let place = base;
    keys.forEach((key, offset) => {
      const isMoved = moved.has(key);
      this.point(from + offset, place, isMoved ? place : place + 1);
      place += isMoved ? 0 : 1;
    });
    this.pointOpenGroups(base);
  }

  /** Rows with no place among them, but for where the held one is: going there moves nothing. */
  private addHome(from: number, to: number): void {
    const { held, rows } = this.input;
    let home = -1;
    if (this.heldAt >= from && this.heldAt < to) {
      home = this.places.length;
      this.start = home;
      const { group } = rows[from];
      this.places.push({ kind: 'before', key: held, anchorKey: null, side: 'before', group });
      this.pointOpenGroups(home);
    }
    for (let at = from; at < to; at++) {
      this.point(at, home, home);
    }
  }

  /** The rows of the groups above give the first place in them. */
  private pointOpenGroups(first: number): void {
    this.openGroups.forEach((at) => this.point(at, first, first));
    this.openGroups = [];
  }

  private point(at: number, upper: number, lower: number): void {
    this.upper[at] = upper;
    this.lower[at] = lower;
  }
}
