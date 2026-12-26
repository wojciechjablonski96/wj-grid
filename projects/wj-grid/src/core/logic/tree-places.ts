import { type RowPlace, type RowPlaces, outwards } from './row-places';
import type { TreeRow } from './row-tree';

/** A row of the page, and how deep it is, from 1. */
export interface TreePageRow<T = unknown> {
  readonly node: TreeRow<T>;
  readonly level: number;
}

/** The rows of a page of a tree, and those that move. */
export interface TreeRowsToPlace {
  /** In display order. */
  readonly rows: readonly TreePageRow[];
  /** None is under another. */
  readonly moved: ReadonlySet<unknown>;
  /** The moved row whose handle started the move, or that the row of the handle is under. */
  readonly held: TreeRow<unknown>;
  /** The rows with the parent of the held one, as shown, on any page. */
  readonly siblings: readonly TreeRow<unknown>[];
  /** The first row after the page that stays; `null` when there is none. */
  readonly next: TreePageRow | null;
}

/**
 * Every place of a page of a tree (#289, D10), as if the moved rows and all under them were not
 * there: before each row, inside one that shows none under it, and after the last row at each level
 * that ends there. `null` when there is none but where the held row is.
 */
export function treePlaces(input: TreeRowsToPlace): RowPlaces | null {
  const list = new TreePlaceList(input);
  const isHomeOnly = list.places.length === 1 && list.home === 0;
  return list.places.length === 0 || isHomeOnly ? null : list;
}

class TreePlaceList implements RowPlaces {
  readonly places: RowPlace[] = [];
  readonly upper: number[] = [];
  readonly inside: number[] = [];
  readonly lower: number[] = [];
  readonly start: number;
  readonly home: number;

  /** For each row of the page, whether it moves, or is under one that does. */
  private readonly goes: readonly boolean[];

  constructor(private readonly input: TreeRowsToPlace) {
    this.goes = rowsThatGo(input);
    const { rows, held } = input;
    const heldAt = rows.findIndex(({ node }) => node.key === held.key);
    const before = this.goes.lastIndexOf(false, heldAt);
    const after = this.goes.indexOf(false, heldAt);
    const isNextSibling = after >= 0 && rows[after].node.parent?.key === held.parent?.key;
    const isCutOff = before < 0 && !isNextSibling;
    if (isCutOff) {
      // Its parent is on the page before, and no row beside it is on this one.
      this.add('before', rows[heldAt], null, held.parent);
    }
    this.addRows();
    this.start = isCutOff ? 0 : this.startAt(rows[heldAt], before, isNextSibling ? after : -1);
    this.home = isCutOff || this.isTogether() ? this.start : -1;
    this.pointMoved(heldAt);
  }

  private addRows(): void {
    const { rows, next: afterPage } = this.input;
    let next: TreePageRow | null = null;
    /** For each row that stays, the next one of the page that does. */
    const following: (TreePageRow | null)[] = [];
    for (let at = rows.length - 1; at >= 0; at--) {
      following[at] = next;
      next = this.goes[at] ? next : rows[at];
    }
    rows.forEach((row, at) => {
      if (this.goes[at]) {
        return;
      }
      this.upper[at] = this.add('before', row, row.node.key, row.node.parent);
      const below = following[at];
      const isParentOf = (other: TreePageRow | null): boolean => other?.node.parent === row.node;
      this.inside[at] = isParentOf(below ?? afterPage) ? -1 : this.addInside(row);
      this.lower[at] = this.places.length;
      if (below !== null) {
        this.addAfter(row, below.level + 1);
      } else if (isParentOf(afterPage)) {
        this.addBeforeNextPage(row, afterPage!);
      } else {
        // The last place of the page is beside the row after it.
        this.addAfter(row, Math.max(1, afterPage?.level ?? 0));
      }
    });
  }

  private addInside(row: TreePageRow): number {
    return this.add('inside', row, this.lastUnder(row.node), row.node, row.level + 1);
  }

  /** The places after a row, from its level out to `end`. */
  private addAfter(row: TreePageRow, end: number): void {
    let last = row.node;
    for (let level = row.level; level >= end; level--) {
      this.add('after', row, last.key, last.parent, level);
      last = last.parent ?? last;
    }
  }

  /** The rows of an open parent start on the next page: under it is before the first of them. */
  private addBeforeNextPage({ node }: TreePageRow, { node: first, level }: TreePageRow): void {
    const { key } = node;
    this.places.push({
      kind: 'after',
      key,
      anchorKey: first.key,
      side: 'before',
      into: node,
      level,
    });
  }

  private add(
    kind: RowPlace['kind'],
    { node, level: ownLevel }: TreePageRow,
    anchorKey: unknown,
    into: TreeRow<unknown> | null,
    level = ownLevel,
  ): number {
    const side = kind === 'before' ? 'before' : 'after';
    return this.places.push({ kind, key: node.key, anchorKey, side, into, level }) - 1;
  }

  /** The last row under one that stays there, shown or not; `null` without any. */
  private lastUnder({ children }: TreeRow<unknown>): unknown {
    for (let at = children.length - 1; at >= 0; at--) {
      if (!this.input.moved.has(children[at].key)) {
        return children[at].key;
      }
    }
    return null;
  }

  /** The place of the held row: before the next one of its parent, else after or in that above. */
  private startAt({ level }: TreePageRow, before: number, nextSibling: number): number {
    if (nextSibling >= 0) {
      return this.upper[nextSibling];
    }
    const isParent = this.input.rows[before].node.key === this.input.held.parent?.key;
    return isParent && this.inside[before] >= 0
      ? this.inside[before]
      : outwards(this.places, this.lower[before], level);
  }

  /** Whether the moved rows are next to each other, under one parent. */
  private isTogether(): boolean {
    const { siblings, moved } = this.input;
    const first = siblings.findIndex(({ key }) => moved.has(key));
    const together = siblings.slice(first, first + moved.size);
    return together.length === moved.size && together.every(({ key }) => moved.has(key));
  }

  /** A row that moves gives the place of the gap it is in; the held one, where it is. */
  private pointMoved(heldAt: number): void {
    let gap = 0;
    let isHeldGap = this.goes.indexOf(false) > heldAt || !this.goes.includes(false);
    this.goes.forEach((goes, at) => {
      if (goes) {
        const place = isHeldGap ? this.start : gap;
        this.upper[at] = place;
        this.lower[at] = place;
        this.inside[at] = -1;
        return;
      }
      gap = this.lower[at];
      const next = this.goes.indexOf(false, at + 1);
      isHeldGap = at < heldAt && (next < 0 || next > heldAt);
    });
  }
}

function rowsThatGo({ rows, moved }: TreeRowsToPlace): readonly boolean[] {
  let movedLevel = Infinity;
  return rows.map(({ node, level }) => {
    if (level <= movedLevel) {
      movedLevel = moved.has(node.key) ? level : Infinity;
    }
    return movedLevel !== Infinity;
  });
}
