import { type Signal, isDevMode, signal } from '@angular/core';
import type { CellMenuCommands } from '../../core/contracts/cell-menu-commands';
import type { ChartPort } from '../../core/contracts/chart-port';
import { gridPortsOf } from '../../core/services/grid-ports';

/** Ties a chart to its grid, which has one chart at most (#891, D2). */
export class GridLink {
  /** `null` until it is bound to a grid without a chart. */
  readonly port: Signal<ChartPort | null>;

  private readonly current = signal<ChartPort | null>(null);
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;

  /** `commands` is what the grid asks of the chart. */
  constructor(private readonly commands: CellMenuCommands) {
    this.port = this.current.asReadonly();
  }

  /** Leaves the grid before it, if any. */
  bindTo(grid: object): void {
    this.leave();
    const port = gridPortsOf(grid)?.chart;
    if (!port) {
      warn('`for` is not a wj-grid; bind it with a template reference.');
      return;
    }
    this.unbind = port.bind(this.commands, () => this.leave());
    if (!this.unbind) {
      warn('the grid has another wj-grid-chart, and this one is ignored; bind one per grid.');
      return;
    }
    this.current.set(port);
  }

  leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.current.set(null);
  }
}

function warn(message: string): void {
  if (isDevMode()) {
    console.warn(`wj-grid-chart: ${message}`);
  }
}
