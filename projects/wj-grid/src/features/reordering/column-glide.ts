import { signal } from '@angular/core';
import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import { Glides, SHORTEST, canGlide, waysBetween } from '../../core/logic/glide';
import { LIFTED } from '../../core/logic/lifted';
import { COLUMN_CELL, cellsOfUnit, groupCellsOf, ownElements } from './column-cells';
import type { ColumnLift } from './column-lift';
import type { StartedDrag } from './column-press';
import type { DragGeometry } from './drag-geometry';

/**
 * The cells of one column, its header among them. Not one over several columns (#288), which is at
 * its place at once.
 */
const COLUMN_CELLS = `${COLUMN_CELL}:not([aria-colspan])`;

const NO_COLUMNS: ReadonlySet<string> = new Set();

/** The drag whose columns glide: its side and its unit. */
type GlidingDrag = Pick<StartedDrag, 'bounds' | 'isStuck' | 'unitIds' | 'row'>;

/** Where the columns and the group cells of a side are seen, in content x. */
interface Places {
  readonly columns: ReadonlyMap<string, number>;
  /** By the row and the columns of each cell (`groupCells`). */
  readonly groups: ReadonlyMap<string, number>;
}

/** What glides after the next render. */
interface Departure extends Places {
  /** Where the unit was let go, or null while it is dragged: it is then under the pointer. */
  readonly unit: number | null;
}

/**
 * The columns that make room for a dragged one glide from where they were seen to their new place
 * (#857, D5), and so does that one when it is put down (#947, D4).
 */
export class ColumnGlide<T> {
  /** Where the columns were before a change that waits for its render, or null. */
  private from: Departure | null = null;

  private readonly glides = new Glides();
  private readonly unitOnItsWay = signal(NO_COLUMNS);

  /** The columns of a unit that is let go, until it is at its place; empty at any other time. */
  readonly settlingIds = this.unitOnItsWay.asReadonly();

  constructor(
    private readonly port: Pick<
      ColumnDragPort<T>,
      'host' | 'columnModel' | 'headerCellOf' | 'filterCellOf' | 'afterRender'
    >,
    private readonly geometry: Pick<DragGeometry<T>, 'contentX'>,
    private readonly lift: Pick<ColumnLift<T>, 'seenAt' | 'putDown'>,
  ) {}

  /** Runs `change`, which gives the columns other places, and lets them glide there. */
  run(drag: GlidingDrag, change: () => void): void {
    if (this.from === null && canGlide()) {
      this.from = { ...this.placesOf(drag), unit: null };
      this.port.afterRender(() => this.start(drag));
    }
    change();
  }

  /**
   * Runs `change`, which ends the drag, and lets the unit glide to its place with the others. It
   * stays under the pointer until the render: put down before, it would be seen at its old place.
   */
  settle(drag: GlidingDrag, change: () => void): void {
    const seenAt = this.lift.seenAt(drag);
    if (seenAt === null) {
      this.cancel();
    } else {
      const unit = this.geometry.contentX(seenAt, drag.isStuck);
      this.from = { ...(this.from ?? this.placesOf(drag)), unit };
      this.unitOnItsWay.set(drag.unitIds);
      this.port.afterRender(() => this.start(drag));
    }
    change();
  }

  /** The columns and the unit are at their places at once: those they glide from no longer hold. */
  cancel(): void {
    this.from = null;
    this.glides.stop();
    this.lift.putDown();
    this.unitOnItsWay.set(NO_COLUMNS);
  }

  /** The render is done: what is seen elsewhere now glides there. */
  private start(drag: GlidingDrag): void {
    const { from } = this;
    if (!from) {
      return;
    }
    this.from = null;
    this.glides.stop();
    if (from.unit !== null) {
      this.lift.putDown();
    }
    if (!canGlide()) {
      this.unitOnItsWay.set(NO_COLUMNS);
      return;
    }
    const now = this.placesOf(drag);
    this.glideGroups(drag, waysBetween(from.groups, now.groups));
    this.glideColumns(waysBetween(from.columns, now.columns));
    if (from.unit !== null) {
      this.glideUnit(drag, from.unit);
    }
  }

  /** The unit stays above the others on its way (#947, D3). */
  private glideUnit(drag: GlidingDrag, from: number): void {
    const seenAt = this.lift.seenAt(drag);
    const x = seenAt === null ? 0 : from - this.geometry.contentX(seenAt, drag.isStuck);
    if (Math.abs(x) < SHORTEST) {
      this.unitOnItsWay.set(NO_COLUMNS);
      return;
    }
    for (const cell of cellsOfUnit(this.port, drag.unitIds, drag.row)) {
      cell.classList.add(LIFTED);
      this.glides.start(cell, { x }, () => {
        cell.classList.remove(LIFTED);
        this.unitOnItsWay.set(NO_COLUMNS);
      });
    }
  }

  private glideGroups(drag: GlidingDrag, ways: ReadonlyMap<string, number>): void {
    if (ways.size === 0) {
      return;
    }
    const cells = this.groupCells(drag);
    ways.forEach((way, key) => this.glides.start(cells.get(key)!, { x: way }));
  }

  private glideColumns(ways: ReadonlyMap<string, number>): void {
    if (ways.size === 0) {
      return;
    }
    const wayAt = this.port.columnModel.resolved().map(({ id }) => ways.get(id));
    for (const cell of ownElements(this.port.host, COLUMN_CELLS)) {
      const way = wayAt[Number(cell.dataset['col'])];
      if (way !== undefined) {
        this.glides.start(cell, { x: way });
      }
    }
    ways.forEach((way, id) => {
      const filterCell = this.port.filterCellOf(id);
      if (filterCell) {
        this.glides.start(filterCell, { x: way });
      }
    });
  }

  /** Read as they are seen, so with the glides that run. */
  private placesOf(drag: GlidingDrag): Places {
    const placeOf = (cell: HTMLElement): number =>
      this.geometry.contentX(cell.getBoundingClientRect().left, drag.isStuck);
    const columns = new Map<string, number>();
    for (const { id } of drag.bounds) {
      const header = drag.unitIds.has(id) ? null : this.port.headerCellOf(id);
      if (header) {
        columns.set(id, placeOf(header));
      }
    }
    const groups = new Map<string, number>();
    this.groupCells(drag).forEach((cell, key) => groups.set(key, placeOf(cell)));
    return { columns, groups };
  }

  /**
   * The group cells of the side, but those of the unit, by their row and the columns they cover. A
   * cell that is split or joined covers others, so it is not taken for the one it was.
   */
  private groupCells(drag: GlidingDrag): ReadonlyMap<string, HTMLElement> {
    const sideIds = new Set(drag.bounds.map(({ id }) => id));
    const cells = new Map<string, HTMLElement>();
    for (const { element, row, columnIds } of groupCellsOf(this.port)) {
      const isOfSide = columnIds.every((id) => sideIds.has(id));
      const isOfUnit = columnIds.every((id) => drag.unitIds.has(id));
      if (isOfSide && !isOfUnit) {
        const sortedIds = [...columnIds].sort((a, b) => a.localeCompare(b));
        cells.set(JSON.stringify([row, ...sortedIds]), element);
      }
    }
    return cells;
  }
}
