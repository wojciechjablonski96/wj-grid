import {
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  TemplateRef,
  viewChild,
  WritableSignal,
} from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridCellContext,
  WjGridCellsChange,
  WjGridChart,
  wjGridDownload,
  WjGridFormulas,
  WjGridIntl,
  wjGridMoveRows,
  WjGridNote,
  WjGridNoteChange,
  WjGridNotes,
  wjGridPdf,
  WjGridPivot,
  WjGridPivotPanel,
  WjGridQuickFilter,
  WjGridRowDetail,
  WjGridRowsMove,
  WjGridSidePanel,
  WjGridSortControl,
  WjGridSparkline,
  wjGridSparklineText,
  WjGridStatusBar,
  wjGridXlsx,
  wjGridXlsxNotes,
} from '@wojciechjablonski/grid-angular';

import { REGIONS, Sale, salesOf, toneOf } from '../data/sales';
import { withValues } from '../data/with-values';
import { COLUMN_GROUPS, fullGridColumns } from './full-grid-columns';

type Cell = TemplateRef<WjGridCellContext<Sale>>;
type View = 'Groups' | 'List' | 'Pivot';

/** A part of the grid that people turn on and off. */
interface Feature {
  readonly label: string;
  readonly isOn: WritableSignal<boolean>;
  readonly notInPivot?: true;
  readonly notWithCards?: true;
}

const featureOf = (
  label: string,
  limits: Pick<Feature, 'notInPivot' | 'notWithCards'> = {},
): Feature => ({ label, isOn: signal(false), ...limits });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const REVENUE_BY_QUARTER: WjGridPivot = {
  columns: ['quarter'],
  values: [{ columnId: 'revenue' }],
};
/** In rem: from here there is room for the switches and the grid. */
const WIDE = 48;

@Component({
  selector: 'example-full-grid',
  imports: [
    WjGrid,
    WjGridChart,
    WjGridFormulas,
    WjGridNotes,
    WjGridPivotPanel,
    WjGridQuickFilter,
    WjGridRowDetail,
    WjGridSidePanel,
    WjGridSortControl,
    WjGridSparkline,
    WjGridStatusBar,
  ],
  templateUrl: './full-grid.html',
  styleUrl: './full-grid.scss',
})
export class FullGrid implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly grid = viewChild.required<WjGrid<Sale>>(WjGrid);
  private readonly state = viewChild.required<Cell>('state');
  private readonly trend = viewChild.required<Cell>('trend');
  private readonly trendText = wjGridSparklineText(inject(WjGridIntl));

  protected readonly months = MONTHS;
  protected readonly toneOf = toneOf;
  protected readonly views: readonly View[] = ['Groups', 'List', 'Pivot'];
  protected readonly columnGroups = COLUMN_GROUPS;
  protected readonly columns = computed(() =>
    fullGridColumns({
      state: this.state(),
      trend: this.trend(),
      trendText: this.trendText,
      movesRows: this.shows(this.moves),
      isPivot: this.view() === 'Pivot',
    }),
  );
  protected readonly sales = signal(salesOf(1000));
  protected readonly saleId = (sale: Sale): number => sale.id;

  protected readonly groupBy = signal<readonly string[]>(['region']);
  protected readonly pivot = signal<WjGridPivot | null>(null);
  /** The key of a group, as the grid writes it: its path of columns and values. */
  protected readonly openGroups = signal<Readonly<Record<string, boolean>>>({
    [JSON.stringify([['region', REGIONS[0]]])]: true,
  });
  protected readonly openDetails = signal<Readonly<Record<string, boolean>>>({ 1: true });
  protected readonly notes = signal<readonly WjGridNote[]>([
    { rowKey: 2, columnId: 'units', text: 'Two more shops\nsince May.', byline: 'Greta, 4 May' },
    { rowKey: 3, columnId: 'price', text: 'Up by €5 in July.', byline: 'Amara, 11 May' },
  ]);

  protected readonly view = computed<View>(() => {
    if (this.pivot() !== null) {
      return 'Pivot';
    }
    return this.groupBy().length > 0 ? 'Groups' : 'List';
  });
  protected readonly hasCards = computed(() => this.grid().layout() === 'cards');

  protected readonly filterRow = featureOf('Filters in a row', {
    notInPivot: true,
    notWithCards: true,
  });
  protected readonly panel = featureOf('Columns and filters');
  protected readonly chart = featureOf('Chart', { notWithCards: true });
  protected readonly details = featureOf('Months', { notInPivot: true });
  protected readonly moves = featureOf('Move rows', { notInPivot: true });
  protected readonly features = [this.filterRow, this.panel, this.chart, this.details, this.moves];

  /** What is off and why, else what to try. */
  protected readonly line = computed(() => {
    const reasons = [
      ...(this.view() === 'Pivot'
        ? [`Not in a pivot: ${labelsOf(this.features.filter((one) => one.notInPivot))}.`]
        : []),
      ...(this.hasCards()
        ? [`Not with cards: ${labelsOf(this.features.filter((one) => one.notWithCards))}.`]
        : []),
    ];
    return (
      reasons.join(' ') ||
      'Change the units or the price of a product: its revenue is units × price, and the totals follow.'
    );
  });

  protected readonly isWide = signal(false);
  protected readonly api = signal<WjGridApi<Sale> | null>(null);
  protected readonly failure = signal('');

  ngOnInit(): void {
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    this.isWide.set(this.host.offsetWidth >= WIDE * rem);
  }

  protected isOff(feature: Feature): boolean {
    return (
      (feature.notInPivot === true && this.view() === 'Pivot') ||
      (feature.notWithCards === true && this.hasCards())
    );
  }

  protected shows(feature: Feature): boolean {
    return feature.isOn() && !this.isOff(feature);
  }

  /** Always starts the view as it is at first. */
  protected choose(view: View): void {
    this.groupBy.set(view === 'List' ? [] : ['region']);
    this.pivot.set(view === 'Pivot' ? REVENUE_BY_QUARTER : null);
  }

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Sale>): void {
    this.sales.update((sales) => withValues(sales, changes));
  }

  /** The changes are those of a row that goes to another group. */
  protected move(move: WjGridRowsMove<Sale>): void {
    this.sales.update((sales) => withValues(wjGridMoveRows(sales, move), move.changes));
  }

  protected note({ rowKey, columnId, text }: WjGridNoteChange): void {
    this.notes.update((notes) => {
      const others = notes.filter((note) => note.rowKey !== rowKey || note.columnId !== columnId);
      return text === null ? others : [...others, { rowKey, columnId, text, byline: 'You, today' }];
    });
  }

  protected async save(kind: 'xlsx' | 'pdf'): Promise<void> {
    this.failure.set('');
    try {
      const table = this.api()!.getTable();
      const file =
        kind === 'xlsx'
          ? await wjGridXlsx(table, { sheetName: 'Sales', notes: wjGridXlsxNotes })
          : await wjGridPdf(table, { title: 'Sales', landscape: true });
      wjGridDownload(file, `sales.${kind}`);
    } catch {
      this.failure.set('The file could not be made.');
    }
  }
}

const labelsOf = (features: readonly Feature[]): string =>
  features.map(({ label }) => label).join(', ');
