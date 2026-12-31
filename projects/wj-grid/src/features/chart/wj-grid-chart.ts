import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { ChartPort } from '../../core/contracts/chart-port';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { isOneCell } from '../../core/logic/cell-range';
import { drawBars } from '../../core/logic/chart-bars';
import { drawColumns } from '../../core/logic/chart-columns';
import { type ChartData, drawnSeries } from '../../core/logic/chart-data';
import { type ChartDrawing, type ChartFrame, type ChartMark } from '../../core/logic/chart-shapes';
import { WJ_GRID_CHART_EN, type WjGridChartTexts } from '../../core/i18n/chart-texts';
import type { WjGridChartType } from '../../core/model/wj-grid-chart-type';
import { gridPortsOf } from '../../core/services/grid-ports';
import { type ChartBoxFrame, ChartFrameReader } from './chart-frame';
import { ChartReader } from './chart-reader';
import {
  type ShownParts,
  hasNumbers,
  inWords,
  labelOf,
  sentencesOf,
  shownInTable,
  tableOf,
} from './chart-words';
import { ScrollStop } from './scroll-stop';

const DRAW: Readonly<
  Record<WjGridChartType, (data: ChartData, frame: ChartFrame) => ChartDrawing>
> = { columns: drawColumns, bars: drawBars };
const TYPES: readonly WjGridChartType[] = ['columns', 'bars'];

/** Makes the ids of the charts of a page different. */
let charts = 0;

/**
 * Draws the marked cells of a `wj-grid` (#891). A sibling of the grid, bound with a template
 * reference:
 *
 * ```html
 * <wj-grid #grid cellSelection cellMenu [rows]="orders()" [columns]="columns" [rowId]="rowId" />
 * <wj-grid-chart [for]="grid" />
 * ```
 *
 * It is not shown until the user chooses "Chart of these cells" in the menu of the marked cells, or
 * the app sets `open`. While it is open it follows the mark, and the values of its cells. One for
 * each grid: a second one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-chart',
  templateUrl: './wj-grid-chart.html',
  styleUrl: './wj-grid-chart.scss',
  imports: [ChartFrameReader, ScrollStop, WjGridIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.open]': 'shownFor() !== null' },
})
export class WjGridChart implements OnChanges, OnDestroy {
  /** The grid whose cells it draws: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** Whether it is shown. Closed, it forgets its cells; opened, it takes the marked ones. */
  readonly open = model(false);
  /** The kind of chart, which the user may change. */
  readonly type = model<WjGridChartType>('columns');
  /** The title; without it, that of `texts`. */
  readonly label = input<string>();
  /** The words, in English by default; `WJ_GRID_CHART_IT` has the Italian ones. */
  readonly texts = input<WjGridChartTexts>(WJ_GRID_CHART_EN);

  /** `null` until `for` is a grid without a chart. */
  private readonly port = signal<ChartPort | null>(null);
  /** The grid, while the chart is open. @internal */
  protected readonly shownFor = computed(() => (this.open() ? this.port() : null));
  private readonly reader = new ChartReader(this.shownFor);
  private readonly frame = signal<ChartBoxFrame | null>(null);

  protected readonly titleId = `wj-grid-chart-${++charts}`;
  protected readonly statusId = `${this.titleId}-status`;
  protected readonly types = TYPES;
  /** What there is to draw; `null` when nothing is. @internal */
  protected readonly data = computed(() => {
    const data = this.reader.data();
    return hasNumbers(data) ? data : null;
  });
  /** @internal */
  protected readonly isTable = signal(false);
  /** @internal */
  protected readonly legend = computed(() => {
    const data = this.data();
    if (!data) {
      return null;
    }
    const series = drawnSeries(data).map(({ color, name }) => ({ color, words: inWords(name) }));
    return { shared: inWords(data.shared), series };
  });
  /** @internal */
  protected readonly drawing = computed(() => {
    const data = this.data();
    const frame = this.frame();
    const grid = this.shownFor();
    if (!data || !frame || !grid) {
      return null;
    }
    const drawing = DRAW[this.type()](data, { ...frame, locale: grid.intl.locale() });
    return drawing.shownPlaces > 0 ? drawing : null;
  });
  /** @internal */
  protected readonly drawingLabel = computed(() => {
    const data = this.data();
    const drawing = this.drawing();
    const texts = this.texts();
    return data && drawing
      ? labelOf(data, drawing.shownPlaces, texts.kinds[this.type()], texts)
      : null;
  });
  /** @internal */
  protected readonly table = computed(() => {
    const data = this.data();
    return data && this.isTable() ? tableOf(data) : null;
  });
  /** What is not on the page, and why. @internal */
  protected readonly sentences = computed(() => {
    const data = this.data();
    const plan = this.reader.plan();
    return data && plan ? sentencesOf(data, this.shownParts(data), plan, this.texts()) : [];
  });

  private readonly group = viewChild<ElementRef<HTMLElement>>('group');
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  /** What the grid asks. */
  private readonly commands: CellMenuCommands = {
    menuItems: (subject) => this.menuItems(subject),
    runMenuItem: () => this.openWithFocus(),
  };
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;

  constructor() {
    effect(() => this.keepFocus());
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** Takes its item out of the menu of the grid. */
  ngOnDestroy(): void {
    this.leave();
  }

  /** @internal */
  protected onEscape(event: Event): void {
    // What is around the chart, as a dialog, stays open.
    event.stopPropagation();
    this.open.set(false);
  }

  /** @internal */
  protected onKind(select: HTMLSelectElement): void {
    this.type.set(TYPES[select.selectedIndex]);
  }

  /** @internal */
  protected onFrame(frame: ChartBoxFrame): void {
    this.frame.set(frame);
  }

  protected swap(): void {
    this.reader.swap();
  }

  /** @internal */
  protected classOf({ paint, color }: ChartMark): string {
    return `mark ${paint} color-${color}`;
  }

  private shownParts(data: ChartData): ShownParts | null {
    if (this.isTable()) {
      return shownInTable(data);
    }
    const drawing = this.drawing();
    return drawing && { places: drawing.shownPlaces, series: drawnSeries(data).length };
  }

  /** For two cells or more, when the grid has data in them (#891, D3). */
  private menuItems({ source }: CellMenuSubject): readonly MenuItem[] {
    const port = this.port();
    if (!port || isOneCell(source) || !port.marked()) {
      return [];
    }
    const label = this.texts().chartOfCells;
    return [{ kind: 'command', group: 'cells', id: 'chart', icon: 'chart', label }];
  }

  private openWithFocus(): void {
    this.open.set(true);
    this.focusOnceRendered();
  }

  private focusOnceRendered(): void {
    afterNextRender(() => this.group()?.nativeElement.focus(), { injector: this.injector });
  }

  /**
   * The focus is never lost with the part that has it: it goes to the chart, or back to the grid
   * when the chart closes. Runs before the part is taken away.
   */
  private keepFocus(): void {
    const isShown = this.shownFor() !== null;
    this.data();
    this.isTable();
    if (!this.hasFocus()) {
      return;
    }
    if (isShown) {
      afterNextRender(
        () => {
          if (!this.hasFocus()) {
            this.group()?.nativeElement.focus();
          }
        },
        { injector: this.injector },
      );
    } else {
      untracked(() => this.port()?.focusCell());
    }
  }

  private hasFocus(): boolean {
    const { activeElement } = this.element.ownerDocument;
    return !!activeElement && this.element.contains(activeElement);
  }

  private bindTo(grid: object): void {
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
    this.port.set(port);
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.port.set(null);
  }
}

function warn(message: string): void {
  if (isDevMode()) {
    console.warn(`wj-grid-chart: ${message}`);
  }
}
