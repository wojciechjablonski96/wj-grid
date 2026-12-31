import type { CalculatedColumnsPort } from '../contracts/calculated-columns-port';
import type { CellFormulasPort } from '../contracts/cell-formulas-port';
import type { ChartPort } from '../contracts/chart-port';
import type { CombinedFilterPort } from '../contracts/combined-filter-port';
import type { FindPort } from '../contracts/find-port';
import type { NotesPort } from '../contracts/notes-port';
import type { PanelPort } from '../contracts/panel-port';
import type { PagerPort } from '../contracts/pager-port';
import type { PivotPort } from '../contracts/pivot-port';
import type { QuickFilterPort } from '../contracts/quick-filter-port';
import type { SortControlPort } from '../contracts/sort-control-port';
import type { StatusPort } from '../contracts/status-port';

/** What a grid gives the components an app places next to it. */
export interface GridPorts {
  /** For `wj-grid-paginator` (#269). */
  readonly pager: PagerPort;
  /** For `wj-grid-sort-control` (#606). */
  readonly sort: SortControlPort;
  /** For `wj-grid-quick-filter` (#274). */
  readonly quickFilter: QuickFilterPort;
  /** For `wj-grid-combined-filter` (#787). */
  readonly combinedFilter: CombinedFilterPort;
  /** For `wj-grid-find` (#882). */
  readonly find: FindPort;
  /** For `wj-grid-notes` (#892). */
  readonly notes: NotesPort;
  /** For `wj-grid-calculated-columns` (#886). */
  readonly calculatedColumns: CalculatedColumnsPort;
  /** For `wj-grid-formulas` (#887). */
  readonly formulas: CellFormulasPort;
  /** For `wj-grid-pivot` (#888). */
  readonly pivot: PivotPort;
  /** For `wj-grid-chart` (#891). */
  readonly chart: ChartPort;
  /** For `wj-grid-status-bar` (#292). */
  readonly status: StatusPort;
  /** For `wj-grid-side-panel` (#292). */
  readonly panel: PanelPort;
}

/**
 * Each grid's ports, by grid instance (#269, D2; #606, D7). A paginator is a sibling of its grid,
 * not a descendant, so dependency injection cannot reach the grid; and a public member on
 * the grid would be a call an app could make by mistake. The grid registers its ports when it is
 * built, the sibling looks them up from the instance its `for` input names. A `WeakMap`, so a
 * destroyed grid is collected with its ports.
 */
const portsByGrid = new WeakMap<object, GridPorts>();

/** Registers a grid's ports; called once, by the grid. */
export function registerGridPorts(grid: object, ports: GridPorts): void {
  portsByGrid.set(grid, ports);
}

/** The ports of a grid, or `undefined` when `grid` is not one. */
export function gridPortsOf(grid: object): GridPorts | undefined {
  return portsByGrid.get(grid);
}
