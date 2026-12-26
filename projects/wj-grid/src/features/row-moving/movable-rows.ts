import { computed } from '@angular/core';
import type { MovableRowsPort } from '../../core/contracts/movable-rows-port';
import { GroupEntry } from '../../core/logic/group-moves';
import { GroupRow, type DataItem, isAppRow } from '../../core/logic/group-rows';
import type { PlaceRow, RowPlace, RowsToPlace } from '../../core/logic/row-places';
import type { WjGridCellChange } from '../../core/model/wj-grid-cells-change';

/** What moves: the key of the row whose handle started it, and those of all of them. */
export interface HeldRows {
  readonly held: unknown;
  readonly moved: ReadonlySet<unknown>;
}

/** Where rows are in a group, from 1. */
export interface GroupPosition {
  readonly position: number;
  readonly total: number;
  readonly label: string;
}

/**
 * The rows of a page as a move sees them (#289, D3 and D9): those of closed groups with them, and the
 * groups they may go to. Read while rows move, or are about to.
 */
export class MovableRows<T> {
  /** The app's rows of the page and those of its closed groups, by key, as displayed. */
  readonly byKey = computed<ReadonlyMap<unknown, T>>(
    () =>
      new Map(
        this.port
          .items()
          .flatMap((item) => this.rowsOf(item))
          .map((row) => [this.port.rowKey(row), row]),
      ),
  );

  private readonly displayed = computed<readonly PlaceRow[]>(() =>
    this.port.items().map((item) => this.placeRowOf(item)),
  );

  constructor(private readonly port: MovableRowsPort<T>) {}

  /** The rows with some keys, as displayed. */
  withKeys(keys: ReadonlySet<unknown>): readonly T[] {
    return [...this.byKey()].filter(([key]) => keys.has(key)).map(([, row]) => row);
  }

  toPlace({ held, moved }: HeldRows): RowsToPlace {
    const entry = this.entryOf(moved);
    return {
      rows: this.displayed(),
      held,
      moved,
      anchorIn: (group) => this.anchorIn(group as GroupRow<T>, moved, entry),
    };
  }

  /** The values the moved rows need to go next to a row. */
  changesTo(anchor: T, moved: ReadonlySet<unknown>): readonly WjGridCellChange<T>[] {
    return this.entryOf(moved).changesTo(anchor);
  }

  /** Where a place is in its group; `null` without groups. */
  positionIn(place: RowPlace, { held, moved }: HeldRows): GroupPosition | null {
    const group = place.group as GroupRow<T> | null;
    if (group === null) {
      return null;
    }
    const keys = leafRows(group).map((row) => this.port.rowKey(row));
    const next = keys.indexOf(place.anchorKey ?? held) + (place.side === 'after' ? 1 : 0);
    const isStaying = (key: unknown): boolean => !moved.has(key);
    return {
      position: keys.slice(0, next).filter(isStaying).length + 1,
      total: keys.filter(isStaying).length + 1,
      label: this.port.groups.labelOf(group),
    };
  }

  private entryOf(moved: ReadonlySet<unknown>): GroupEntry<T> {
    return new GroupEntry(this.withKeys(moved), this.port.groups.columns(), (row, columnId) =>
      this.port.mayWrite(row, columnId),
    );
  }

  /** The last row that stays, when the others of its innermost group say the rows may join them. */
  private anchorIn(group: GroupRow<T>, moved: ReadonlySet<unknown>, entry: GroupEntry<T>): unknown {
    const isStaying = (row: T): boolean => !moved.has(this.port.rowKey(row));
    const anchor = leafRows(group).filter(isStaying).at(-1);
    if (anchor === undefined) {
      return null;
    }
    const key = this.port.rowKey(anchor);
    const innermost = this.port.groups.groupOfRow(key) ?? group;
    return entry.mayJoin(innermost.rows.filter(isStaying)) ? key : null;
  }

  private rowsOf(item: DataItem<T>): readonly T[] {
    if (isAppRow(item)) {
      return [item];
    }
    return this.isClosed(item) ? leafRows(item) : [];
  }

  private placeRowOf(item: DataItem<T>): PlaceRow {
    if (isAppRow(item)) {
      const key = this.port.rowKey(item);
      return { key, kind: 'row', group: this.port.groups.groupOfRow(key), level: 0 };
    }
    if (item instanceof GroupRow) {
      return {
        key: item.key,
        kind: this.isClosed(item) ? 'closed' : 'group',
        group: item,
        level: item.level,
      };
    }
    return { key: item.key, kind: 'footer', group: item.group, level: item.group.level };
  }

  private isClosed(item: DataItem<T>): item is GroupRow<T> {
    return item instanceof GroupRow && !this.port.groups.isOpen(item);
  }
}

/** The rows of a group in the order they show in, those of inner groups by group. */
function leafRows<T>(group: GroupRow<T>): readonly T[] {
  return group.groups.length === 0 ? group.rows : group.groups.flatMap(leafRows);
}
