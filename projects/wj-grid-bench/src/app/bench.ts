import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  InjectionToken,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCalculatedColumn,
  WjGridCalculatedColumns,
  WjGridChart,
  WjGridColumn,
  WjGridFilters,
  WjGridFind,
  WjGridFormulas,
  type WjGridPivot,
  WjGridPivotPanel,
  type WjGridRemoteRows,
  WjGridSortKey,
  WjGridRowDetail,
  wjGridChangeRows,
} from '@wojciechjablonski/grid-angular';

import { type BenchTarget, BenchWindowApi } from './bench-window-api';
import { sampleChart } from './chart-sample';
import { forgetSearchedTexts } from './forget-searched-texts';
import { FrameStats, GridMeasure, MeasureRow, MeasureSizing } from './grid-measure';
import { MADE_COLUMN, preparePivot, removePivot, turnPivotOff, turnPivotOn } from './pivot-sample';
import { sampleServerTree } from './server-tree-sample';
import { SHUFFLE_SEED, shuffle } from './shuffle';
import { sampleSwitch } from './switch-sample';

/** The rows of every data set: 50,000, the size the #258 requirement names. Specs pass fewer. */
export const BENCH_ROW_COUNT = new InjectionToken<number>('BENCH_ROW_COUNT', {
  factory: () => 50_000,
});

/** The columns of each sizing: 30, except the flexible (#264), wide (#267) and phone (#328) sets. */
const COLUMN_COUNTS: Partial<Record<MeasureSizing, number>> = { flexible: 8, wide: 100, phone: 8 };

/** A `cardBelow` above any window, in rem: the grid always shows cards. */
const ALWAYS_CARDS = 1000;

/** A number of another column, and one that reads the first (#886). */
const CALCULATED: readonly WjGridCalculatedColumn[] = [
  { id: 'gross', header: 'Gross', expression: 'ROUND([c1] * 1.22, 2)' },
  { id: 'band', header: 'Band', expression: 'IF([gross] > 500, "High", "Low") & [gross]' },
];

/** The rows that change at once (#282). */
const CHANGED_ROWS = 100;

/** The groups the rows are put in (#285). */
const GROUPS = 500;

/** The rows under each row of the tree (#286). */
const CHILDREN = 10;

/** Warm-up run first, then the runs the median is taken from. */
const MEDIAN_RUNS = 6;

type Measurement =
  | 'scroll'
  | 'sort'
  | 'calculated'
  | 'formulas'
  | 'changes'
  | 'filter'
  | 'find'
  | 'groups'
  | 'pivot'
  | 'chart'
  | 'tree'
  | 'serverTree'
  | 'details'
  | 'runs'
  | 'drag'
  | 'columns'
  | 'alignment'
  | 'sideways'
  | 'switch';
type DataSet = ReturnType<GridMeasure['generate']>;

const ms = (value: number): string => value.toFixed(1);
const percent = (share: number): string => (share * 100).toFixed(1);
const px = (value: number): string => value.toFixed(2);

/** The median of the runs after the first, which warms up. */
function median(times: readonly number[]): string {
  const sorted = times.slice(1).sort((a, b) => a - b);
  return ms(sorted[Math.floor(sorted.length / 2)]);
}

function frameText(stats: FrameStats): string {
  return (
    `dropped frames ${percent(stats.dropped)} % · p95 ${ms(stats.p95)} ms · ` +
    `max ${ms(stats.max)} ms · mean ${ms(stats.mean)} ms`
  );
}

/**
 * The benchmark page of the data grid (#271): one grid filling the window below a toolbar, and
 * the manual measurements of the #258 harness, each shown on the page and logged. Protocol and
 * pass rule: docs/designs/wj-grid-258-aria-keyboard-texts.md, Non-Functional Requirements.
 */
@Component({
  selector: 'bench-root',
  imports: [
    WjGrid,
    WjGridCalculatedColumns,
    WjGridChart,
    WjGridFind,
    WjGridFormulas,
    WjGridPivotPanel,
    WjGridRowDetail,
  ],
  templateUrl: './bench.html',
  styleUrl: './bench.scss',
})
export class Bench {
  private readonly measure = inject(GridMeasure);
  private readonly injector = inject(Injector);
  private readonly grid = viewChild.required('grid', { read: ElementRef });
  private readonly dataSets = new Map<MeasureSizing, DataSet>();
  protected api!: WjGridApi<MeasureRow>;

  protected readonly sizings: readonly { id: MeasureSizing; label: string }[] = [
    { id: 'fixed', label: 'Fixed widths' },
    { id: 'flexible', label: 'Flexible widths' },
    { id: 'wrapped', label: 'Wrapped text' },
    { id: 'wide', label: '100 columns' },
    { id: 'phone', label: 'Phone width' },
  ];
  protected readonly measurements: readonly {
    id: Measurement;
    label: string;
    /** Whether it needs the header, or cells to mark, which cards do not have (#328). */
    tableOnly?: boolean;
  }[] = [
    { id: 'scroll', label: 'Measure' },
    { id: 'sort', label: 'Measure sorting' },
    { id: 'calculated', label: 'Measure calculated columns' },
    { id: 'formulas', label: 'Measure formulas' },
    { id: 'changes', label: 'Measure changed rows' },
    { id: 'filter', label: 'Measure filtering' },
    { id: 'find', label: 'Measure finding' },
    { id: 'groups', label: 'Measure groups' },
    { id: 'pivot', label: 'Measure a pivot' },
    { id: 'chart', label: 'Measure a chart', tableOnly: true },
    { id: 'tree', label: 'Measure a tree' },
    { id: 'serverTree', label: 'Measure the tree of a server' },
    { id: 'details', label: 'Measure row details' },
    { id: 'runs', label: 'Measure repeated values', tableOnly: true },
    { id: 'drag', label: 'Measure dragging', tableOnly: true },
    { id: 'columns', label: 'Measure move and hide' },
    { id: 'alignment', label: 'Measure column geometry', tableOnly: true },
    { id: 'sideways', label: 'Measure sideways', tableOnly: true },
    { id: 'switch', label: 'Measure switching layout' },
  ];

  /** The size of CI, and twice as many, that of #294. */
  protected readonly rowCounts: readonly number[] = [inject(BENCH_ROW_COUNT), 100_000];
  protected readonly rowCount = signal(this.rowCounts[0]);
  protected readonly sizing = signal<MeasureSizing>('fixed');
  protected readonly title = computed(
    () =>
      `Performance: ${this.rowCount().toLocaleString('en')} rows × ` +
      `${COLUMN_COUNTS[this.sizing()] ?? 30} columns`,
  );
  /** One top and one bottom pinned row (#270); off, the run is the gate's. */
  protected readonly pinned = signal(false);
  /** Every fifth row 4.5 rem tall (#268): rows of given heights, at any density. */
  protected readonly tallRows = signal(false);
  /** Cards instead of a table (#328). */
  protected readonly cards = signal(false);
  protected readonly cardBelow = computed(() => (this.cards() ? ALWAYS_CARDS : undefined));
  /** The grid at the width of a phone, 22.5 rem, for the `phone` set (#328). */
  protected readonly phone = signal(false);

  protected readonly columns = signal<readonly WjGridColumn<MeasureRow>[]>([]);
  protected readonly rows = signal<readonly MeasureRow[]>([]);
  protected readonly sort = signal<readonly WjGridSortKey[]>([]);
  protected readonly filters = signal<WjGridFilters>({});
  protected readonly quickFilter = signal('');
  /** Their component is there only while their time is taken (#886). */
  protected readonly calculated = signal<readonly WjGridCalculatedColumn[]>([]);
  /** There only while its own time is taken, so the other numbers stay comparable (#882). */
  protected readonly hasFind = signal(false);
  /** Their component is there only while their time is taken (#887). */
  protected readonly hasFormulas = signal(false);
  protected readonly pivot = signal<WjGridPivot | null>(null);
  /** Its component is there only while its time is taken (#888). */
  protected readonly hasPivot = signal(false);
  /** There only while its time is taken (#891). */
  protected readonly hasChart = signal(false);
  protected readonly isChartOpen = signal(false);
  protected readonly findText = signal('');
  protected readonly groupBy = signal<readonly string[]>([]);
  protected readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  protected readonly parentId = signal<((row: MeasureRow) => number | null) | undefined>(undefined);
  /** The rows of a server, there only while their time is taken (#885). */
  protected readonly remote = signal<WjGridRemoteRows<MeasureRow> | undefined>(undefined);
  protected readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  /** Rows have a detail only while that is measured, so the other numbers stay comparable (#287). */
  protected readonly hasRowDetails = signal(false);
  protected readonly openRowDetails = signal<Readonly<Record<string, boolean>>>({});
  /** On only while its own time is taken, so the other numbers stay comparable. */
  protected readonly marksCells = signal(false);
  protected readonly selectedKeys = signal<readonly unknown[]>([]);
  protected readonly order = signal<readonly string[]>([]);
  protected readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  protected readonly topRows = computed(() => this.pinnedRow(-1));
  protected readonly bottomRows = computed(() => this.pinnedRow(-2));
  protected readonly rowMinHeight = computed(() =>
    this.tallRows() ? (row: MeasureRow) => (row.id % 5 === 1 ? 4.5 : 0) : undefined,
  );
  protected readonly rowId = (row: MeasureRow): number => row.id;

  protected readonly measuring = signal(false);
  protected readonly results = signal<Partial<Record<Measurement, string>>>({});

  private readonly runs: Record<Measurement, () => Promise<string>> = {
    scroll: () => this.measureScroll(),
    sort: () => this.measureSort(),
    calculated: () => this.measureCalculated(),
    formulas: () => this.measureFormulas(),
    changes: () => this.measureChanges(),
    filter: () => this.measureFilter(),
    find: () => this.measureFind(),
    groups: () => this.measureGroups(),
    pivot: () => this.measurePivot(),
    chart: () => this.measureChart(),
    tree: () => this.measureTree(),
    serverTree: () => this.measureServerTree(),
    details: () => this.measureDetails(),
    runs: () => this.measureRuns(),
    drag: () => this.measureDrag(),
    columns: () => this.measureColumns(),
    alignment: () => this.measureAlignment(),
    sideways: () => this.measureSideways(),
    switch: () => this.measureSwitch(),
  };

  /** What the samples drive that the page and the driver both take. */
  private readonly target: BenchTarget = {
    columns: this.columns,
    rows: this.rows,
    sort: this.sort,
    quickFilter: this.quickFilter,
    order: this.order,
    visibility: this.visibility,
    pinned: this.pinned,
    tallRows: this.tallRows,
    cards: this.cards,
    phone: this.phone,
    groupBy: this.groupBy,
    pivot: this.pivot,
    hasPivot: this.hasPivot,
    marksCells: this.marksCells,
    hasChart: this.hasChart,
    isChartOpen: this.isChartOpen,
    remote: this.remote,
    parentId: this.parentId,
    openRows: this.openRows,
    grid: () => this.gridElement(),
  };

  /** Exposes the measurement functions to the driver as `window.wjGridBench` (#271). */
  constructor() {
    const view = inject(DOCUMENT).defaultView;
    if (!view) {
      return;
    }
    view.wjGridBench = new BenchWindowApi(this.target, this.measure, this.injector);
    inject(DestroyRef).onDestroy(() => delete view.wjGridBench);
  }

  protected changeSizing(event: Event): void {
    const sizing = (event.target as HTMLSelectElement).value as MeasureSizing;
    this.sizing.set(sizing);
    this.phone.set(sizing === 'phone');
  }

  /** Drops the data sets of the other size; the rows shown stay until the next measurement. */
  protected changeRowCount(event: Event): void {
    this.rowCount.set(Number((event.target as HTMLSelectElement).value));
    this.dataSets.clear();
  }

  protected changePinned(event: Event): void {
    this.pinned.set((event.target as HTMLInputElement).checked);
  }

  protected changeTallRows(event: Event): void {
    this.tallRows.set((event.target as HTMLInputElement).checked);
  }

  protected changeCards(event: Event): void {
    this.cards.set((event.target as HTMLInputElement).checked);
  }

  /** Runs one measurement, then shows its result and logs it. */
  protected async run(measurement: Measurement): Promise<void> {
    this.measuring.set(true);
    this.results.update((results) => ({ ...results, [measurement]: undefined }));
    try {
      const result = await this.runs[measurement]();
      console.log(`wj-grid bench, ${measurement}: ${result}`);
      this.results.update((results) => ({ ...results, [measurement]: result }));
    } finally {
      this.measuring.set(false);
    }
  }

  /** A pinned row with the values of the first data row, while there are data rows. */
  private pinnedRow(id: number): readonly MeasureRow[] {
    const first = this.rows()[0];
    return this.pinned() && first ? [{ id, cells: first.cells }] : [];
  }

  /** The data set of the current sizing, generated once, in the driver's shuffled order. */
  private data(): DataSet {
    const sizing = this.sizing();
    let data = this.dataSets.get(sizing);
    if (!data) {
      const generated = this.measure.generate(this.rowCount(), COLUMN_COUNTS[sizing] ?? 30, sizing);
      data = { columns: generated.columns, rows: shuffle(generated.rows, SHUFFLE_SEED) };
      this.dataSets.set(sizing, data);
    }
    return data;
  }

  private gridElement(): HTMLElement {
    return this.grid().nativeElement;
  }

  private rendered(): Promise<void> {
    return new Promise((resolve) => afterNextRender(() => resolve(), { injector: this.injector }));
  }

  /** Shows the whole data set of the current sizing and waits for it to render. */
  private async showData(): Promise<DataSet> {
    const data = this.data();
    this.columns.set(data.columns);
    this.rows.set(data.rows);
    await this.rendered();
    return data;
  }

  /** Each run: `reset`, a render, then the time from `change` to the settled end point. */
  private async medianTime(change: () => void, reset: () => unknown): Promise<string> {
    const times: number[] = [];
    for (let run = 0; run < MEDIAN_RUNS; run++) {
      await reset();
      await this.rendered();
      times.push(await this.measure.timeToRender(change, this.injector));
    }
    return median(times);
  }

  /** The median of a sample that the driver takes too, which leaves the page as it was. */
  private async medianSample(sample: () => Promise<number>): Promise<string> {
    const times: number[] = [];
    for (let run = 0; run < MEDIAN_RUNS; run++) {
      times.push(await sample());
    }
    return median(times);
  }

  /** The first frame of the whole data set, then frame deltas while scrolling down for 4 s. */
  private async measureScroll(): Promise<string> {
    const data = this.data();
    // Start from an empty grid, so every run measures the same first render.
    if (this.rows().length > 0 || this.columns() !== data.columns) {
      this.rows.set([]);
      this.columns.set(data.columns);
      await this.rendered();
    }
    const paint = await this.measure.timeToRender(() => this.rows.set(data.rows), this.injector);
    const grid = this.gridElement();
    grid.scrollTop = 0;
    const stats = this.measure.frameStats(await this.measure.scrollFrames(grid));
    return `First frame ${ms(paint)} ms · ${frameText(stats)}`;
  }

  /**
   * Sorting (#260): from setting the sort to the next frame, for a text column, a number column
   * and a text column with accents (the collator's slow path). Pass: under 300 ms
   * (docs/designs/wj-grid-260-sorting.md).
   */
  private async measureSort(): Promise<string> {
    const data = await this.showData();
    const text = await this.sortTime('c0');
    const number = await this.sortTime('c1');
    this.columns.set(
      data.columns.map((c) =>
        c.id === 'c0' ? { ...c, format: (v: unknown) => `Élan ${String(v)}` } : c,
      ),
    );
    const accent = await this.sortTime('c0');
    this.sort.set([]);
    this.columns.set(data.columns);
    return (
      `Sort to next frame (median of 5): text ${text} ms · number ${number} ms · ` +
      `accented text ${accent} ms`
    );
  }

  /**
   * Calculated columns (#886): from setting the sort to the next frame, by one that reads a number
   * and by one that joins texts and reads the first. Next to it, the number they read.
   */
  private async measureCalculated(): Promise<string> {
    await this.showData();
    this.calculated.set(CALCULATED);
    await this.rendered();
    const read = await this.sortTime('c1');
    const number = await this.sortTime('gross');
    const text = await this.sortTime('band');
    this.sort.set([]);
    this.calculated.set([]);
    return (
      `Sort to next frame (median of 5): the number they read ${read} ms · ` +
      `calculated number ${number} ms · calculated text ${text} ms`
    );
  }

  /**
   * Formulas in cells (#887): a running total, where each row reads the one above. From one changed
   * number, in the first row and so in every total, and from a sort by the totals, to the next frame.
   */
  private async measureFormulas(): Promise<string> {
    const { rows, columns } = await this.showData();
    const formulas = new Map(
      rows.map(({ id }, index) => [
        id,
        index === 0 ? '=[c1]' : `=[run]"${rows[index - 1].id}" + [c1]`,
      ]),
    );
    const run: WjGridColumn<MeasureRow> = {
      id: 'run',
      header: 'Running total',
      type: 'number',
      formulas: true,
      sortable: true,
      value: ({ id }) => formulas.get(id),
    };
    this.columns.set([run, ...columns.slice(1)]);
    this.hasFormulas.set(true);
    await this.rendered();
    // At the end, where what is shown needs all the rows above it.
    this.gridElement().scrollTop = this.gridElement().scrollHeight;
    await this.rendered();
    const put = [{ ...rows[0], cells: rows[1].cells }];
    const change = await this.medianTime(
      () => this.rows.update((now) => wjGridChangeRows(now, { rowId: this.rowId, put })),
      () => this.rows.set(rows),
    );
    this.rows.set(rows);
    const sort = await this.sortTime('run');
    this.sort.set([]);
    this.hasFormulas.set(false);
    this.columns.set(columns);
    return (
      `Running total to next frame (median of 5): one changed number ${change} ms · ` +
      `sort by the total ${sort} ms`
    );
  }

  /** Sorts by one column, ascending and descending in turn. */
  private sortTime(columnId: string): Promise<string> {
    let run = 0;
    return this.medianTime(
      () => this.sort.set([{ columnId, direction: run++ % 2 ? 'desc' : 'asc' }]),
      () => this.sort.set([]),
    );
  }

  /**
   * 100 rows that change at once (#282), of rows sorted by a text and by a number column, and of
   * rows that all become new objects, which are sorted again. Target of the first two: under 50 ms
   * (docs/designs/wj-grid-282-row-changes.md).
   */
  private async measureChanges(): Promise<string> {
    const { rows } = await this.showData();
    const put = rows
      .slice(0, CHANGED_ROWS)
      .map((row, index) => ({ ...row, cells: rows[rows.length - 1 - index].cells }));
    const changeSome = (): void =>
      this.rows.update((now) => wjGridChangeRows(now, { rowId: this.rowId, put }));
    const changeAll = (): void => this.rows.set(rows.map((row) => ({ ...row })));
    const timeFor = (columnId: string, change: () => void): Promise<string> => {
      this.sort.set([{ columnId, direction: 'asc' }]);
      return this.medianTime(change, () => this.rows.set(rows));
    };
    const text = await timeFor('c0', changeSome);
    const number = await timeFor('c1', changeSome);
    const all = await timeFor('c0', changeAll);
    this.sort.set([]);
    this.rows.set(rows);
    return (
      `${CHANGED_ROWS} changed rows to next frame (median of 5): sorted by text ${text} ms · ` +
      `by number ${number} ms · every row new, by text ${all} ms`
    );
  }

  /**
   * Filtering (#272): from setting a condition on a text column to the next frame, on the rows as
   * they are and sorted by that column, which a filter must not sort again. Target: under 200 ms
   * for 100,000 rows (docs/designs/wj-grid-272-column-filters.md).
   */
  private async measureFilter(): Promise<string> {
    const data = await this.showData();
    this.columns.set(data.columns.map((c) => (c.id === 'c0' ? { ...c, filterable: true } : c)));
    const unsorted = await this.filterTime('c0');
    this.sort.set([{ columnId: 'c0', direction: 'asc' }]);
    const sorted = await this.filterTime('c0');
    this.sort.set([]);
    const values = await this.valueListTime('c0');
    const quick = await this.quickFilterTime();
    const selection = await this.selectionTime();
    const range = await this.rangeTime();
    this.columns.set(data.columns);
    return (
      `Filter to next frame (median of 5): text ${unsorted} ms · sorted rows ${sorted} ms · ` +
      `list of values ${values} ms · quick filter, first word ${quick.first} ms, ` +
      `then ${quick.next} ms · select all rows ${selection.all} ms, one row less ${selection.one} ms · ` +
      `range of every cell, one row less ${range} ms`
    );
  }

  /**
   * Finding (#882): the first letter, which reads the texts of all the rows, then a longer text and one
   * in nearly every row, and a scroll with the marks of that one. Targets for 100,000 rows of 8 columns:
   * 1 s and 200 ms (docs/designs/wj-grid-882-find.md).
   */
  private async measureFind(): Promise<string> {
    await this.showData();
    this.hasFind.set(true);
    await this.rendered();
    const target = { rows: this.rows, text: this.findText };
    const first = await this.medianTime(
      () => this.findText.set('1'),
      () => forgetSearchedTexts(target, '1', () => this.rendered()),
    );
    this.findText.set('1');
    const longer = await this.medianTime(
      () => this.findText.set('12'),
      () => this.findText.set('1'),
    );
    const shorter = await this.medianTime(
      () => this.findText.set('1'),
      () => this.findText.set('12'),
    );
    const grid = this.gridElement();
    grid.scrollTop = 0;
    const stats = this.measure.frameStats(await this.measure.scrollFrames(grid));
    this.findText.set('');
    this.hasFind.set(false);
    return (
      `Find to next frame (median of 5): first letter ${first} ms · one more ${longer} ms · ` +
      `one less ${shorter} ms · scrolling the marks: ${frameText(stats)}`
    );
  }

  /**
   * Grouping by a column of 500 values with a total (#285), closing one group and opening them all.
   * Targets: that of a sort, under 300 ms (docs/designs/wj-grid-285-row-grouping.md).
   */
  private async measureGroups(): Promise<string> {
    const data = await this.showData();
    const columns = data.columns.map((column): WjGridColumn<MeasureRow> => {
      if (column.id === 'c0') {
        return { ...column, groupable: true, value: (row) => `Group ${row.id % GROUPS}` };
      }
      return column.id === 'c1' ? { ...column, aggregate: 'sum' } : column;
    });
    this.columns.set(columns);
    const group = await this.medianTime(
      () => this.groupBy.set(['c0']),
      () => this.groupBy.set([]),
    );
    this.groupBy.set(['c0']);
    const plain = await this.timeOpenings();
    this.columns.set([{ id: 'number', header: 'Row number', rowNumber: true }, ...columns]);
    const numbered = await this.timeOpenings();
    this.groupBy.set([]);
    this.columns.set(data.columns);
    return (
      `Groups to next frame (median of 5): group ${group} ms · ${plain} · ` +
      `with row numbers: ${numbered}`
    );
  }

  /** Closes one group, and opens them all (#285); with the numbers of the rows too (#883). */
  private async timeOpenings(): Promise<string> {
    this.api.closeAllRowGroups();
    const closed = this.openRowGroups();
    const [first] = Object.keys(closed);
    const one = await this.medianTime(
      () => this.openRowGroups.set({ [first]: false }),
      () => this.openRowGroups.set({}),
    );
    const all = await this.medianTime(
      () => this.openRowGroups.set({}),
      () => this.openRowGroups.set(closed),
    );
    this.openRowGroups.set({});
    return `close one ${one} ms · open all ${all} ms`;
  }

  /**
   * A pivot (#888) of 12 values with four totals each, next to 500 groups of rows, and a sort of the
   * groups by one of its columns. Target of the first, for 100,000 rows: under 500 ms
   * (docs/designs/wj-grid-888-pivot.md).
   */
  private async measurePivot(): Promise<string> {
    const { columns } = await this.showData();
    const { target } = this;
    preparePivot(target);
    const pivot = await this.medianTime(
      () => turnPivotOn(target),
      () => turnPivotOff(target),
    );
    const sort = await this.sortTime(MADE_COLUMN);
    if (!this.gridElement().querySelector('[aria-sort="descending"]')) {
      throw new Error('No column of the pivot was sorted');
    }
    this.sort.set([]);
    removePivot(target, columns);
    return `Pivot to next frame (median of 5): pivot ${pivot} ms · sort by a column of it ${sort} ms`;
  }

  /**
   * A chart (#891) of every row with three columns, a name and two numbers, from its opening to the
   * settled end point. Target for 100,000 rows: 100 ms
   * (docs/designs/wj-grid-891-chart-of-cells.md).
   */
  private async measureChart(): Promise<string> {
    await this.showData();
    const time = await this.medianSample(() =>
      sampleChart(this.target, this.measure, this.injector),
    );
    return `Chart to next frame (median of 5): every row of three columns ${time} ms`;
  }

  /**
   * The tree of a server (#885) with 10,000 rows here in 200 contents, whatever "Rows" says, from the
   * arrival of one more block to the settled end point. Target: that of a tree, under 300 ms
   * (docs/designs/wj-grid-271-performance-benchmark.md).
   */
  private async measureServerTree(): Promise<string> {
    await this.showData();
    const time = await this.medianSample(() =>
      sampleServerTree(this.target, this.measure, this.injector),
    );
    return `Tree of a server to next frame (median of 5): one more block ${time} ms`;
  }

  /**
   * A tree of ten rows under each (#286): opening one with every row shown, opening them all,
   * selecting one with all those under it, and the next word of the quick filter. Targets: that of a sort, under 300 ms
   * (docs/designs/wj-grid-286-tree-data.md).
   */
  private async measureTree(): Promise<string> {
    await this.showData();
    // Under row 0 are rows 10 to 19, and so on: five levels for 50,000 rows.
    this.parentId.set(({ id }) => (id < CHILDREN ? null : Math.floor(id / CHILDREN) - 1));
    // The grid has its tree once it renders, and knows what to open.
    await this.rendered();
    this.api.openAllRows();
    const open = this.openRows();
    const parents = Object.keys(open).length;
    const one = await this.medianTime(
      () => this.openRows.set(open),
      () => this.openRows.set({ ...open, 0: false }),
    );
    const all = await this.medianTime(
      () => this.openRows.set(open),
      () => this.openRows.set({}),
    );
    const select = await this.medianTime(
      () => this.pressOnFirstRow(' '),
      () => this.selectedKeys.set([]),
    );
    // Counts are told, so that a measure of nothing shows.
    const selected = this.selectedKeys().length;
    this.selectedKeys.set([]);
    // Its texts are read once, before what is measured.
    this.quickFilter.set('1');
    const filter = await this.medianTime(
      () => this.quickFilter.set('12'),
      () => this.quickFilter.set('1'),
    );
    this.quickFilter.set('');
    this.parentId.set(undefined);
    this.openRows.set({});
    return (
      `Tree to next frame (median of 5): open one ${one} ms · open ${parents} rows ${all} ms · ` +
      `select ${selected} rows from the first ${select} ms · next word of the quick filter ${filter} ms`
    );
  }

  /**
   * Scrolling with values shown once for the rows that repeat them, in two columns (#288): each row
   * scrolled may move the row that shows them.
   */
  private async measureRuns(): Promise<string> {
    const data = await this.showData();
    this.columns.set(
      data.columns.map((column, index) =>
        index < 2 ? { ...column, spanRows: (row: MeasureRow) => row.id % 4 !== 0 } : column,
      ),
    );
    await this.rendered();
    const grid = this.gridElement();
    grid.scrollTop = 0;
    const stats = this.measure.frameStats(await this.measure.scrollFrames(grid));
    const hidden = grid.querySelectorAll('.repeated').length;
    this.columns.set(data.columns);
    return `Scrolling repeated values: ${frameText(stats)} · ${hidden} hidden`;
  }

  /**
   * The details of rows (#287): opening the first one, which gives every row a running offset, and one
   * more. The budget is 300 ms, that of a sort (docs/designs/wj-grid-287-row-details.md).
   */
  private async measureDetails(): Promise<string> {
    await this.showData();
    this.hasRowDetails.set(true);
    await this.rendered();
    // The first ones shown, so that drawing them counts.
    const [one, two] = this.rows().map(({ id }) => id);
    this.gridElement().scrollTop = 0;
    await this.rendered();
    const first = await this.medianTime(
      () => this.openRowDetails.set({ [one]: true }),
      () => this.openRowDetails.set({}),
    );
    const next = await this.medianTime(
      () => this.openRowDetails.set({ [one]: true, [two]: true }),
      () => this.openRowDetails.set({ [one]: true }),
    );
    const shown = this.gridElement().querySelectorAll('[data-wj-grid-detail]').length;
    this.openRowDetails.set({});
    this.hasRowDetails.set(false);
    return `Details to next frame (median of 5): open the first ${first} ms · one more ${next} ms · ${shown} shown`;
  }

  /**
   * The quick filter over every column (#274): the first word reads the texts of all the rows, so
   * each run starts from texts not read yet; the next words only search them. Targets for 100,000 rows of
   * 8 columns: 1 s and 200 ms (docs/designs/wj-grid-274-quick-filter.md).
   */
  private async quickFilterTime(): Promise<{ first: string; next: string }> {
    const first = await this.medianTime(
      () => this.quickFilter.set('1'),
      () =>
        forgetSearchedTexts({ rows: this.rows, text: this.quickFilter }, '1', () =>
          this.rendered(),
        ),
    );
    this.quickFilter.set('1');
    let run = 0;
    const next = await this.medianTime(
      () => this.quickFilter.set(`1 ${run++ % 10}`),
      () => this.quickFilter.set('1'),
    );
    this.quickFilter.set('');
    return { first, next };
  }

  private pressOnFirstRow(key: string): void {
    const grid: HTMLElement = this.grid().nativeElement;
    const cell = grid.querySelector<HTMLElement>('.sizer [data-col="0"]')!;
    cell.focus();
    cell.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  /** Selecting every row, then taking one out (#275); target: 200 ms each for 100,000 rows. */
  private async selectionTime(): Promise<{ all: string; one: string }> {
    const all = await this.medianTime(
      () => this.api.selectAll(),
      () => this.selectedKeys.set([]),
    );
    this.api.selectAll();
    const keys = this.selectedKeys();
    const one = await this.medianTime(
      () => this.selectedKeys.set(keys.slice(1)),
      () => this.selectedKeys.set(keys),
    );
    this.selectedKeys.set([]);
    return { all, one };
  }

  /** Shift+ArrowUp with every cell marked (#276); target: 50 ms. */
  private async rangeTime(): Promise<string> {
    this.marksCells.set(true);
    await this.rendered();
    document.querySelector<HTMLElement>('[data-wj-grid-cell][data-row="1"]')?.focus();
    const press = (key: string, keys: KeyboardEventInit): void => {
      const init = { key, bubbles: true, cancelable: true, ...keys };
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', init));
    };
    press('a', { ctrlKey: true });
    await this.rendered();
    const time = await this.medianTime(
      () => press('ArrowUp', { shiftKey: true }),
      () => press('ArrowDown', { shiftKey: true }),
    );
    this.marksCells.set(false);
    return time;
  }

  /** Showing the values of a column in the filter dialog (#273): it reads and sorts them all. */
  private async valueListTime(columnId: string): Promise<string> {
    const times: number[] = [];
    for (let run = 0; run < MEDIAN_RUNS; run++) {
      this.api.openColumnFilter(columnId);
      await this.rendered();
      const [, byValue] = this.gridElement().querySelectorAll<HTMLElement>('dialog [type=radio]');
      times.push(await this.measure.timeToRender(() => byValue.click(), this.injector));
      await this.closeDialog();
    }
    return median(times);
  }

  private async closeDialog(): Promise<void> {
    const dialog = this.gridElement().querySelector('dialog');
    if (!dialog) {
      throw new Error('The filter dialog did not open');
    }
    const closed = new Promise((resolve) =>
      dialog.addEventListener('close', resolve, { once: true }),
    );
    dialog.close();
    await closed;
    await this.rendered();
  }

  /** Filters by another digit each time, so every run does the work. */
  private filterTime(columnId: string): Promise<string> {
    let run = 0;
    return this.medianTime(
      () =>
        this.filters.set({
          [columnId]: { conditions: [{ operator: 'contains', value: String(run++ % 10) }] },
        }),
      () => this.filters.set({}),
    );
  }

  /** Dragging the first column's handle for 4 s (#261, Goal 8 of wj-grid-261-resizing.md). */
  private async measureDrag(): Promise<string> {
    await this.showData();
    const handle = this.gridElement().querySelector<HTMLElement>('.resize-handle');
    if (!handle) {
      return 'No resize handle found';
    }
    const stats = this.measure.frameStats(await this.measure.dragFrames(handle));
    return `Dragging a column: ${frameText(stats)}`;
  }

  /**
   * Moving one column and hiding one (#262, Goal 13 of wj-grid-262-column-reorder.md): from the
   * write to the next frame, through `columns` and through `order` and `visibility`.
   */
  private async measureColumns(): Promise<string> {
    const data = await this.showData();
    const [first, ...rest] = data.columns;
    const moved = [...rest, first];
    const hidden = data.columns.filter((c) => c.id !== 'c2');
    const reset = (): void => this.columns.set(data.columns);
    const columnsMove = await this.medianTime(() => this.columns.set(moved), reset);
    const columnsHide = await this.medianTime(() => this.columns.set(hidden), reset);
    const movedIds = moved.map((c) => c.id);
    const orderMove = await this.medianTime(
      () => this.order.set(movedIds),
      () => this.order.set([]),
    );
    this.columns.set(data.columns.map((c) => (c.id === 'c2' ? { ...c, hideable: true } : c)));
    const visibilityHide = await this.medianTime(
      () => this.visibility.set({ c2: false }),
      () => this.visibility.set({}),
    );
    this.order.set([]);
    this.visibility.set({});
    reset();
    return (
      `Move and hide to next frame (median of 5): through columns, move ${columnsMove} ms · ` +
      `hide ${columnsHide} ms; through order and visibility, move ${orderMove} ms · ` +
      `hide ${visibilityHide} ms`
    );
  }

  /** Each header cell's offset and width, and the largest gap to the first body row (#264). */
  private async measureAlignment(): Promise<string> {
    await this.showData();
    const { header, maxGap } = this.measure.cellOffsets(this.gridElement());
    const cells = header.map((cell) => `${px(cell.offset)}+${px(cell.width)}`).join(' ');
    return (
      `${header.length} columns · largest header-to-body gap ${px(maxGap)} px · ` +
      `offset+width: ${cells}`
    );
  }

  /**
   * Scrolling sideways (#267): frame deltas at 50 and at 200 px per frame, the frames in which
   * an edge of the band between the stuck columns showed no cell, and the cells the data rows
   * render.
   */
  private async measureSideways(): Promise<string> {
    await this.showData();
    const grid = this.gridElement();
    // bandCoverage probes with elementFromPoint, which finds nothing outside the viewport.
    grid.scrollIntoView({ block: 'nearest' });
    const at50 = await this.sidewaysStats(grid, 50);
    const at200 = await this.sidewaysStats(grid, 200);
    const uncoveredAt50 = await this.measure.bandCoverage(grid, { step: 50 });
    const uncoveredAt200 = await this.measure.bandCoverage(grid, { step: 200 });
    return (
      `Scrolling sideways: at 50 px per frame p95 ${ms(at50.p95)} ms, dropped frames ` +
      `${percent(at50.dropped)} %, frames with a gap ${uncoveredAt50}; at 200 px per frame ` +
      `p95 ${ms(at200.p95)} ms, dropped frames ${percent(at200.dropped)} %, frames with a gap ` +
      `${uncoveredAt200} · ${this.measure.dataCellCount(grid)} cells in the data rows`
    );
  }

  /** Switching between table and cards (#328), halfway down the rows, each way. */
  private async measureSwitch(): Promise<string> {
    await this.showData();
    const wasCards = this.cards();
    const target = { cards: this.cards, grid: () => this.gridElement() };
    const toCards: number[] = [];
    const toTable: number[] = [];
    try {
      for (let run = 0; run < MEDIAN_RUNS; run++) {
        toCards.push(await sampleSwitch(target, 'cards', this.measure, this.injector));
        toTable.push(await sampleSwitch(target, 'table', this.measure, this.injector));
      }
    } finally {
      this.cards.set(wasCards);
    }
    return (
      `Switching layout (median of 5): to cards ${median(toCards)} ms · ` +
      `to table ${median(toTable)} ms`
    );
  }

  private async sidewaysStats(grid: HTMLElement, step: number): Promise<FrameStats> {
    return this.measure.frameStats(await this.measure.scrollFrames(grid, { axis: 'inline', step }));
  }
}
