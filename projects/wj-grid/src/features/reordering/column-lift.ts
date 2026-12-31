import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import { LIFTED, cellsOfUnit } from './column-cells';
import type { StartedDrag } from './column-press';

/** What the lift reads of a drag: its unit and the pressed header row. */
export type LiftedUnit = Pick<StartedDrag, 'unitIds' | 'row'>;

/**
 * The cells of the dragged unit, seen under the pointer (#947, D1). They are the cells of the grid,
 * so their values, colours and controls are there without a copy of them.
 */
export class ColumnLift<T> {
  private cells: ReadonlySet<HTMLElement> = new Set();

  constructor(
    private readonly port: Pick<
      ColumnDragPort<T>,
      'host' | 'columnModel' | 'headerCellOf' | 'filterCellOf'
    >,
  ) {}

  /**
   * The unit is seen with its left edge at viewport x `left`. The cells are looked for each time:
   * a render draws others, and another order can make one a cell over several columns.
   */
  place(unit: LiftedUnit, left: number): void {
    const home = this.homeOf(unit);
    if (home === null) {
      return;
    }
    const cells = new Set(cellsOfUnit(this.port, unit.unitIds, unit.row));
    this.cells.forEach((cell) => {
      if (!cells.has(cell)) {
        putDown(cell);
      }
    });
    cells.forEach((cell) => {
      cell.classList.add(LIFTED);
      cell.style.translate = `${left - home}px`;
    });
    this.cells = cells;
  }

  /** Every cell is at its place at once. */
  putDown(): void {
    this.cells.forEach(putDown);
    this.cells = new Set();
  }

  /** The viewport x of the left edge of the unit as it is seen; null when it is not shown. */
  seenAt(unit: LiftedUnit): number | null {
    return leftmost(this.headersOf(unit).map((header) => header.getBoundingClientRect().left));
  }

  /** The viewport x of the left edge of the unit in the layout, where a release leaves it. */
  private homeOf(unit: LiftedUnit): number | null {
    return leftmost(
      this.headersOf(unit).map(
        (header) =>
          header.getBoundingClientRect().left - (Number.parseFloat(header.style.translate) || 0),
      ),
    );
  }

  private headersOf({ unitIds }: LiftedUnit): HTMLElement[] {
    return Array.from(unitIds, (id) => this.port.headerCellOf(id)).filter((cell) => cell !== null);
  }
}

function putDown(cell: HTMLElement): void {
  cell.classList.remove(LIFTED);
  cell.style.translate = '';
}

function leftmost(lefts: readonly number[]): number | null {
  return lefts.length > 0 ? Math.min(...lefts) : null;
}
