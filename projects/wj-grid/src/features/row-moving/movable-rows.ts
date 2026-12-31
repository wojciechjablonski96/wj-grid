import { computed } from '@angular/core';
import type { MovableRowsPort } from '../../core/contracts/movable-rows-port';
import { GroupEnd } from '../../core/logic/group-end';
import { GroupEntry } from '../../core/logic/group-moves';
import { GroupRow, type DataItem, isAppRow } from '../../core/logic/group-rows';
import {
  type PlaceRow,
  type RowPlace,
  type RowPlaces,
  areBeside,
  rowPlaces,
} from '../../core/logic/row-places';
import type { WjGridRowsMove } from '../../core/model/wj-grid-rows-move';
import { type HeldRows, type MoveScope, type PositionWithin, rowsWith } from './move-scope';

const NO_KEYS: ReadonlySet<unknown> = new Set();

/**
 * The rows of a page as a move sees them (#289, D3 and D9): those of closed groups with them, and the
 * groups they may go to. Read while rows move, or are about to.
 */
export class MovableRows<T> implements MoveScope<T> {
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

  /** The rows that closed groups hide and a server has more of: they stay (#785, D8). */
  private readonly staying = computed<ReadonlySet<unknown>>(
    () =>
      new Set(
        this.port
          .items()
          .filter((item) => this.isClosed(item) && !item.isComplete)
          .flatMap((item) => this.rowsOf(item))
          .map((row) => this.port.rowKey(row)),
      ),
  );

  constructor(private readonly port: MovableRowsPort<T>) {}

  movedOf(keys: readonly unknown[]): ReadonlySet<unknown> {
    return new Set(keys.filter((key) => !this.staying().has(key)));
  }

  whichGo(moved: ReadonlySet<unknown>): (key: unknown) => boolean {
    return (key) => moved.has(key);
  }

  placesFor({ held, moved }: HeldRows): RowPlaces | null {
    const entry = this.entryOf(this.leaving(moved));
    return rowPlaces({
      rows: this.displayed(),
      held,
      moved,
      anchorIn: (group) => this.anchorIn(group as GroupRow<T>, moved, entry),
    });
  }

  /** Where rows of another grid can go; `null` when they cannot. */
  placesForOthers(rows: readonly T[]): RowPlaces | null {
    const entry = this.entryOf(rows);
    return rowPlaces({
      rows: this.displayed(),
      held: undefined,
      moved: NO_KEYS,
      anchorIn: (group) => this.anchorIn(group as GroupRow<T>, NO_KEYS, entry),
    });
  }

  requestForOthers(place: RowPlace, rows: readonly T[]): Omit<WjGridRowsMove<T>, 'rows'> {
    const anchor = this.byKey().get(place.anchorKey) as T;
    return { anchor, side: place.side, changes: this.entryOf(rows).changesTo(anchor) };
  }

  /** All that leaves the grid with them. */
  leaving(moved: ReadonlySet<unknown>): readonly T[] {
    return rowsWith(this.byKey(), moved);
  }

  requestFor(place: RowPlace, moved: ReadonlySet<unknown>): Omit<WjGridRowsMove<T>, 'rows'> {
    return this.requestForOthers(place, this.leaving(moved));
  }

  positionOf(place: RowPlace, { held, moved }: HeldRows): PositionWithin | null {
    const group = place.into as GroupRow<T> | null;
    if (group === null) {
      return null;
    }
    const keys = leafRows(group).map((row) => this.port.rowKey(row));
    const next = keys.indexOf(place.anchorKey ?? held) + (place.side === 'after' ? 1 : 0);
    const isStaying = (key: unknown): boolean => !moved.has(key);
    // Those that only the server has count too (#785).
    const notHere = Math.max(group.count - keys.length, 0);
    return {
      position: keys.slice(0, next).filter(isStaying).length + 1,
      total: keys.filter(isStaying).length + notHere + 1,
      label: this.port.groups.labelOf(group),
    };
  }

  /** The app may have moved the rows and not written the values that put them in the group. */
  areAt(place: RowPlace, moved: ReadonlySet<unknown>): boolean {
    const { groupOfRow } = this.port.groups;
    const group = groupOfRow(place.anchorKey);
    const areInGroup = [...moved].every((key) => groupOfRow(key) === group);
    return areInGroup && areBeside([...this.byKey().keys()], place, moved);
  }

  private entryOf(rows: readonly T[]): GroupEntry<T> {
    return new GroupEntry(rows, this.port.groups.columns(), (row, columnId) =>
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
    // The rows of a tree have places of their own, in `MovableTree`.
    const group = item instanceof GroupEnd ? item.group : null;
    return { key: item.key, kind: 'footer', group, level: group?.level ?? 0 };
  }

  private isClosed(item: DataItem<T>): item is GroupRow<T> {
    return item instanceof GroupRow && !this.port.groups.isOpen(item);
  }
}

/** The rows of a group in the order they show in, those of inner groups by group. */
function leafRows<T>(group: GroupRow<T>): readonly T[] {
  return group.groups.length === 0 ? group.rows : group.groups.flatMap(leafRows);
}
