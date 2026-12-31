import {
  ApplicationRef,
  Component,
  EnvironmentInjector,
  createComponent,
  signal,
  viewChild,
} from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_CHART_EN,
  WjGrid,
  type WjGridApi,
  type WjGridCellMenu,
  WjGridChart,
  type WjGridChartType,
  type WjGridColumn,
  type WjGridColumnGroup,
  WjGridFormulas,
  WjGridFullWidthRow,
  WjGridPaginator,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import type { ChartPort } from '../../core/contracts/chart-port';
import type { ChartCells } from '../../core/logic/chart-cells';
import { gridPortsOf } from '../../core/services/grid-ports';
import { cell, focusInPlace, keydown, settle, useGrid } from './grid-dom';

/* A grid whose cells can be drawn (#891). Row `i` of the data is `aria-rowindex` `i + 2`. */

export interface Shop {
  readonly id: number;
  readonly city: string;
  readonly country: string;
  readonly sales: number | string | null;
  readonly costs: number | null;
  readonly parent?: number;
}

export const SHOPS: readonly Shop[] = [
  { id: 1, city: 'Bergen', country: 'Norway', sales: 40, costs: 25 },
  { id: 2, city: 'Porto', country: 'Portugal', sales: 60, costs: 30 },
  { id: 3, city: 'Oslo', country: 'Norway', sales: 20, costs: null },
  { id: 4, city: 'Faro', country: 'Portugal', sales: 10, costs: 15 },
];

/** So many, called "City 1", "City 2"… */
export function shops(count: number): Shop[] {
  return Array.from({ length: count }, (_, at) => ({
    id: at + 1,
    city: `City ${at + 1}`,
    country: 'Norway',
    sales: at + 1,
    costs: 1,
  }));
}

export const CITY = 0;
export const COUNTRY = 1;
export const SALES = 2;
export const COSTS = 3;

export const SHOP_COLUMNS: readonly WjGridColumn<Shop>[] = [
  { id: 'city', header: 'City', field: 'city', rowHeader: true },
  { id: 'country', header: 'Country', field: 'country', groupable: true },
  { id: 'sales', header: 'Sales', field: 'sales', type: 'number', aggregate: 'sum' },
  { id: 'costs', header: 'Costs', field: 'costs', type: 'number' },
];

@Component({
  imports: [WjGrid, WjGridChart, WjGridFormulas, WjGridFullWidthRow, WjGridPaginator],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      #grid
      ariaLabel="Shops"
      cellSelection
      [cellMenu]="cellMenu()"
      [columnGroups]="columnGroups()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [isFullWidthRow]="isFullWidthRow()"
      [parentId]="parentId()"
      [quickFilter]="quickFilter()"
      [rowGroupFooters]="footers()"
      [rowId]="rowId"
      [rows]="rows()"
      [style.height.rem]="24"
      [style.width.rem]="50"
      [(openRowGroups)]="openRowGroups"
      [(order)]="order"
      [(sort)]="sort"
      [(visibility)]="visibility"
      (apiReady)="api = $event"
    >
      <ng-template wjGridFullWidthRow>Note</ng-template>
    </wj-grid>
    @if (hasChart()) {
      <wj-grid-chart
        [fileName]="fileName()"
        [for]="target() ?? grid"
        [label]="label()"
        [style.block-size]="chartHeight()"
        [style.inline-size]="chartWidth()"
        [texts]="texts()"
        [(open)]="open"
        [(type)]="type"
      />
    }
    @if (hasFormulas()) {
      <wj-grid-formulas [for]="grid" />
    }
    @if (pageSize(); as size) {
      <wj-grid-paginator [for]="grid" [pageSize]="size" />
    }
  `,
})
export class ChartHost {
  api!: WjGridApi<Shop>;
  readonly grid = viewChild.required<WjGrid<Shop>>('grid');
  readonly columns = signal(SHOP_COLUMNS);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal(SHOPS);
  readonly groupBy = signal<readonly string[]>([]);
  readonly footers = signal(false);
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly order = signal<readonly string[]>([]);
  readonly quickFilter = signal('');
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly cellMenu = signal<WjGridCellMenu<Shop> | boolean>(true);
  readonly isFullWidthRow = signal<((row: Shop) => boolean) | undefined>(undefined);
  readonly parentId = signal<((row: Shop) => number | undefined) | undefined>(undefined);
  readonly hasFormulas = signal(false);
  readonly pageSize = signal<number | undefined>(undefined);
  /** The chart is there from the start, and closed. */
  readonly hasChart = signal(false);
  readonly target = signal<object | undefined>(undefined);
  readonly open = signal(false);
  readonly type = signal<WjGridChartType>('columns');
  readonly label = signal<string | undefined>(undefined);
  readonly fileName = signal('chart');
  readonly texts = signal(WJ_GRID_CHART_EN);
  readonly chartWidth = signal('40rem');
  readonly chartHeight = signal<string | null>(null);
  readonly rowId = (row: Shop): number => row.id;
}

export async function showShops(
  prepare: (host: ChartHost) => void = () => undefined,
): Promise<{ readonly fixture: ComponentFixture<ChartHost>; readonly host: ChartHost }> {
  const fixture = TestBed.createComponent(ChartHost);
  prepare(fixture.componentInstance);
  useGrid(fixture);
  await settle();
  return { fixture, host: fixture.componentInstance };
}

/** Marks the cells between two, each a row of the data and a column, both from 0. */
export async function markCells(
  from: readonly [number, number],
  to: readonly [number, number],
): Promise<void> {
  const headers = document.querySelectorAll(
    'wj-grid [role="row"]:has([role="columnheader"])',
  ).length;
  focusInPlace(cell(from[0] + headers + 1, from[1]));
  await settle();
  const extend = (key: string, times: number): void => {
    Array.from({ length: times }).forEach(() => keydown({ key, shiftKey: true }));
  };
  extend('ArrowDown', to[0] - from[0]);
  extend('ArrowRight', to[1] - from[1]);
  await settle();
}

/** What the grid gives a chart next to it. */
export function chartPort(grid: object): ChartPort {
  return gridPortsOf(grid)!.chart;
}

/** The marked cells of a chart: the keys of the rows, with a group by its label, and the columns. */
export function markedIn(port: ChartPort): ChartCells | null {
  const cells = port.marked();
  const rows = port.source().rowsOf(cells?.rowKeys ?? []);
  return cells && { ...cells, rowKeys: rows.map(({ key, names }) => names?.join(' / ') ?? key) };
}

/** The host with a chart; `prepare` may open it. */
export function showChart(
  prepare: (host: ChartHost) => void = () => undefined,
): ReturnType<typeof showShops> {
  return showShops((host) => {
    host.hasChart.set(true);
    prepare(host);
  });
}

/** The chart of the sales and the costs of three shops. */
export async function drawnChart(
  ...args: Parameters<typeof showChart>
): ReturnType<typeof showChart> {
  const shown = await showChart(...args);
  await markCells([0, SALES], [2, COSTS]);
  shown.host.open.set(true);
  await settle();
  return shown;
}

/** The clock the chart waits on, moved by `pass` alone until the test ends. */
export function fakeClock(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

export async function pass(ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await settle();
}

/** An open chart on the page beside a grid of any host, until the test ends. */
export async function chartBeside(grid: object): Promise<void> {
  const hostElement = document.body.appendChild(document.createElement('wj-grid-chart'));
  const chartOfGrid = createComponent(WjGridChart, {
    environmentInjector: TestBed.inject(EnvironmentInjector),
    hostElement,
  });
  chartOfGrid.setInput('for', grid);
  chartOfGrid.setInput('open', true);
  TestBed.inject(ApplicationRef).attachView(chartOfGrid.hostView);
  onTestFinished(() => {
    chartOfGrid.destroy();
    hostElement.remove();
  });
  await settle();
}

export function chart(): HTMLElement {
  return document.querySelector<HTMLElement>('wj-grid-chart')!;
}

/** The part of the chart that has the focus when it opens; `null` while it is closed. */
export function chartGroup(): HTMLElement | null {
  return chart().querySelector<HTMLElement>('[role="group"][tabindex="-1"]');
}

export function chartButton(label: string): HTMLButtonElement | undefined {
  return [...chart().querySelectorAll('button')].find(
    (button) => (button.getAttribute('aria-label') ?? button.textContent)!.trim() === label,
  );
}

/** The drawing in words. */
export function drawingLabel(): string | null {
  return chart().querySelector('svg[role="img"]')?.getAttribute('aria-label') ?? null;
}

/** The names in the legend. */
export function legend(): string[] {
  return textsOf('.legend .name');
}

/** What is under each of them. */
export function legendValues(): string[] {
  return textsOf('.legend .value');
}

/** What is before the legend: the names that are shared, and the place that is pointed at. */
export function legendHeading(): string {
  return textsOf('.heading').join('');
}

/** Moves the mouse over the drawing, to a part of its width and of its height. */
export async function pointAt(x: number, y = 0.5): Promise<void> {
  const svg = chart().querySelector('svg.drawing')!;
  const { left, top, width, height } = svg.getBoundingClientRect();
  const at = { clientX: left + x * width, clientY: top + y * height };
  svg.dispatchEvent(
    new PointerEvent('pointermove', { ...at, bubbles: true, pointerType: 'mouse' }),
  );
  await settle();
}

/** What the chart says under the drawing. */
export function sentences(): string[] {
  return textsOf('.sentence');
}

export function chartStatus(): string {
  return textsOf('[role="status"]').join('');
}

/** The rows of the table, the header first. */
export function chartTable(): string[][] {
  return [...chart().querySelectorAll('tr')].map((row) =>
    [...row.children].map((one) => one.textContent!.trim()),
  );
}

function textsOf(selector: string): string[] {
  return [...chart().querySelectorAll(selector)].map((one) => one.textContent!.trim());
}
