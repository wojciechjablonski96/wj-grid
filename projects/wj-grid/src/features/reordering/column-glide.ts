import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import type { StartedDrag } from './column-press';
import type { DragGeometry } from './drag-geometry';

/** How long a column takes to its new place, in ms. */
const DURATION = 150;
/** The shortest way that is worth a glide, in px. */
const SHORTEST = 1;
/**
 * The cells of one column, its header among them. Not one over several columns (#288), nor those of
 * the group rows that stay at the top (#285): they are at their place at once.
 */
const COLUMN_CELLS = '[data-wj-grid-cell][data-col]:not([aria-colspan], .stuck-groups *)';

/** The drag whose columns glide: its side, and the unit, which does not. */
type GlidingDrag = Pick<StartedDrag, 'bounds' | 'isStuck' | 'unitIds'>;

/** Where the columns and the group cells of a side are seen, in content x. */
interface Places {
  readonly columns: ReadonlyMap<string, number>;
  /** By the row and the columns of each cell (`groupCells`). */
  readonly groups: ReadonlyMap<string, number>;
}

/**
 * The columns that make room for a dragged one glide from where they were seen to their new place
 * (#857, D5). Web Animations, and not a CSS transition: the render moves the cells in the DOM,
 * which ends transitions.
 */
export class ColumnGlide<T> {
  /** Where the columns were before a change that waits for its render, or null. */
  private from: Places | null = null;

  private readonly running = new Set<Animation>();

  constructor(
    private readonly port: Pick<
      ColumnDragPort<T>,
      'host' | 'columnModel' | 'headerCellOf' | 'filterCellOf' | 'afterRender'
    >,
    private readonly geometry: Pick<DragGeometry<T>, 'contentX'>,
  ) {}

  /** Runs `change`, which gives the columns other places, and lets them glide there. */
  run(drag: GlidingDrag, change: () => void): void {
    if (this.from === null && canGlide()) {
      this.from = this.placesOf(drag);
      this.port.afterRender(() => this.start(drag));
    }
    change();
  }

  /** The columns are at their places at once: those they glide from no longer hold. */
  cancel(): void {
    this.from = null;
    this.stopRunning();
  }

  /** The render is done: what is seen elsewhere now glides there. */
  private start(drag: GlidingDrag): void {
    const { from } = this;
    if (!from) {
      return;
    }
    this.from = null;
    this.stopRunning();
    const now = this.placesOf(drag);
    this.glideGroups(drag, waysBetween(from.groups, now.groups));
    this.glideColumns(waysBetween(from.columns, now.columns));
  }

  private stopRunning(): void {
    this.running.forEach((animation) => animation.cancel());
    this.running.clear();
  }

  private glideGroups(drag: GlidingDrag, ways: ReadonlyMap<string, number>): void {
    if (ways.size === 0) {
      return;
    }
    const cells = this.groupCells(drag);
    ways.forEach((way, key) => this.glide(cells.get(key)!, way));
  }

  private glideColumns(ways: ReadonlyMap<string, number>): void {
    if (ways.size === 0) {
      return;
    }
    const wayAt = this.port.columnModel.resolved().map(({ id }) => ways.get(id));
    for (const cell of ownElements(this.port.host, COLUMN_CELLS)) {
      const way = wayAt[Number(cell.dataset['col'])];
      if (way !== undefined) {
        this.glide(cell, way);
      }
    }
    ways.forEach((way, id) => {
      const filterCell = this.port.filterCellOf(id);
      if (filterCell) {
        this.glide(filterCell, way);
      }
    });
  }

  private glide(cell: HTMLElement, way: number): void {
    const animation = cell.animate(
      { translate: [`${way}px 0`, 'none'] },
      { duration: DURATION, easing: 'ease-out' },
    );
    this.running.add(animation);
    animation.onfinish = () => this.running.delete(animation);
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
    const { host, columnModel } = this.port;
    const elements = new Map(
      ownElements(host, '[data-wj-grid-group]').map((cell) => [cell.dataset['wjGridGroup'], cell]),
    );
    const sideIds = new Set(drag.bounds.map(({ id }) => id));
    const shownIds = columnModel.resolved().map(({ id }) => id);
    const cells = new Map<string, HTMLElement>();
    columnModel.headerPlan().groupRows.forEach((row, rowIndex) => {
      for (const item of row) {
        const element = item.kind === 'group' ? elements.get(item.key) : undefined;
        const ids = shownIds.slice(item.firstColumn, item.firstColumn + item.span);
        const isOfSide = ids.every((id) => sideIds.has(id));
        const isOfUnit = ids.every((id) => drag.unitIds.has(id));
        if (element && isOfSide && !isOfUnit) {
          const sortedIds = ids.sort((a, b) => a.localeCompare(b));
          cells.set(JSON.stringify([rowIndex, ...sortedIds]), element);
        }
      }
    });
    return cells;
  }
}

/** Not with reduced motion, nor in forced colours, as the fades of the buttons (#854, D6). */
function canGlide(): boolean {
  return (
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !matchMedia('(forced-colors: active)').matches
  );
}

/** How far each place is from the one it was, in px, for those that are elsewhere. */
function waysBetween(
  from: ReadonlyMap<string, number>,
  now: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> {
  const ways = new Map<string, number>();
  now.forEach((place, key) => {
    const way = (from.get(key) ?? place) - place;
    if (Math.abs(way) >= SHORTEST) {
      ways.set(key, way);
    }
  });
  return ways;
}

/** The elements of this grid, without those of a grid inside it. */
function ownElements(host: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.closest('wj-grid') === host,
  );
}
