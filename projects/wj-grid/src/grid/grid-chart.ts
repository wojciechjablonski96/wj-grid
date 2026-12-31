import { type DestroyRef, signal, untracked } from '@angular/core';
import type { CellMenuCommands, CellMenuSubject } from '../core/contracts/cell-menu-commands';
import type { ChartPort } from '../core/contracts/chart-port';
import type { MenuItem } from '../core/contracts/menu-contributor';
import type { CellPlace } from '../core/logic/cell-range';

/**
 * The grid's side of `wj-grid-chart` (#891): the one place for it, and what the menu of cells asks
 * it. What a chart is made of is in the component, which most grids do not have.
 */
export class GridChart implements CellMenuCommands {
  private readonly bound = signal<CellMenuCommands | null>(null);
  /** What the component gets. */
  readonly port: ChartPort;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<ChartPort, 'bind'>,
  ) {
    this.port = { ...grid, bind: (chart, onGone) => this.bind(chart, onGone) };
  }

  menuItems(subject: CellMenuSubject): readonly MenuItem[] {
    return this.bound()?.menuItems(subject) ?? [];
  }

  runMenuItem(id: string, cell: CellPlace): void {
    this.bound()?.runMenuItem(id, cell);
  }

  private bind(chart: CellMenuCommands, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      return null;
    }
    this.bound.set(chart);
    const forget = this.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }
}
