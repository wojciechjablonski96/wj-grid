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
  linkedSignal,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { isOneCell } from '../../core/logic/cell-range';
import { type ChartData, drawnSeries } from '../../core/logic/chart-data';
import { type ChartLegend, LEGEND_MARK_SIZE } from '../../core/logic/chart-legend';
import { wjGridDownload } from '../../core/export/download';
import { WJ_GRID_CHART_EN, type WjGridChartTexts } from '../../core/i18n/chart-texts';
import type { WjGridChartType } from '../../core/model/wj-grid-chart-type';
import { focusedFrom } from '../../core/logic/shadow-root';
import { CHART_TYPES, DRAW_CHART, legendOf } from './chart-drawings';
import { type ChartBoxFrame, ChartFrameReader } from './chart-frame';
import { pictureOf } from './chart-picture-of-page';
import { ChartReader } from './chart-reader';
import {
  type ShownParts,
  hasNumbers,
  labelOf,
  noPieInWords,
  sentencesOf,
  shownInTable,
  tableOf,
} from './chart-words';
import { GridLink } from './grid-link';
import { PlacePointer } from './place-pointer';
import { PointedPlace } from './pointed-place';
import { ScrollStop } from './scroll-stop';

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
  imports: [ChartFrameReader, PlacePointer, ScrollStop, WjGridIcon],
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
  /** The name of the file of "Save as picture", without `.png`. */
  readonly fileName = input('chart');
  /** The words, in English by default; `WJ_GRID_CHART_IT` has the Italian ones. */
  readonly texts = input<WjGridChartTexts>(WJ_GRID_CHART_EN);

  private readonly link = new GridLink({
    menuItems: (subject) => this.menuItems(subject),
    runMenuItem: () => this.openWithFocus(),
  });
  /** The grid, while the chart is open. @internal */
  protected readonly shownFor = computed(() => (this.open() ? this.link.port() : null));
  private readonly reader = new ChartReader(this.shownFor);
  private readonly frame = signal<ChartBoxFrame | null>(null);

  /** @internal */
  protected readonly titleId = `wj-grid-chart-${++charts}`;
  /** @internal */
  protected readonly statusId = `${this.titleId}-status`;
  /** @internal */
  protected readonly types = CHART_TYPES;
  /** @internal */
  protected readonly markBox = `0 0 ${LEGEND_MARK_SIZE} ${LEGEND_MARK_SIZE}`;
  /** What there is to draw; `null` when nothing is. @internal */
  protected readonly data = computed(() => {
    const data = this.reader.data();
    return hasNumbers(data) ? data : null;
  });
  /** @internal */
  protected readonly isTable = signal(false);
  /** Why there is no pie of the data. */
  private readonly noPie = computed(() => {
    const data = this.data();
    return data && this.type() === 'pie' ? noPieInWords(data, this.texts()) : null;
  });
  /** What there is to draw as this kind. */
  private readonly drawable = computed(() => (this.noPie() ? null : this.data()));
  private readonly locale = computed(() => this.shownFor()?.intl.locale() ?? 'en');
  /** @internal */
  protected readonly drawing = computed(() => {
    const data = this.drawable();
    const frame = this.frame();
    if (!data || !frame || this.isTable()) {
      return null;
    }
    const drawing = DRAW_CHART[this.type()](data, { ...frame, locale: this.locale() });
    return drawing.shownPlaces > 0 ? drawing : null;
  });
  /** @internal */
  protected readonly pointed = new PointedPlace(this.reader.plan, this.data, this.drawing);
  /** The box behind the place that is pointed at. @internal */
  protected readonly band = computed(() => {
    const place = this.pointed.place();
    return place === null ? null : (this.drawing()?.bands[place] ?? null);
  });
  /** @internal */
  protected readonly legend = computed(() => this.legendFor(this.pointed.place()));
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
  /** Another one each time that other cells are shown, or in another way. */
  private readonly view = computed(() => [this.type(), this.isTable(), this.reader.plan()]);
  /** The last picture could not be made, and nothing has changed since. */
  private readonly hasFailed = linkedSignal({ source: this.view, computation: () => false });
  /** Why there is no drawing, or no picture of it. @internal */
  protected readonly status = computed(() => {
    const texts = this.texts();
    if (!this.data()) {
      return texts.empty;
    }
    if (this.isTable()) {
      return '';
    }
    return this.noPie() ?? (this.hasFailed() ? texts.pictureFailed : '');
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

  constructor() {
    effect(() => this.keepFocus());
    // The table does not read it, and a place that goes meanwhile must be forgotten.
    effect(() => void this.pointed.place());
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.link.bindTo(this.for());
    }
  }

  /** Takes its item out of the menu of the grid. */
  ngOnDestroy(): void {
    this.link.leave();
  }

  /** @internal */
  protected onEscape(event: Event): void {
    // What is around the chart, as a dialog, stays open.
    event.stopPropagation();
    this.open.set(false);
  }

  /** @internal */
  protected onKind(select: HTMLSelectElement): void {
    this.type.set(CHART_TYPES[select.selectedIndex]);
  }

  /** @internal */
  protected onFrame(frame: ChartBoxFrame): void {
    this.frame.set(frame);
  }

  /** @internal */
  protected swap(): void {
    this.reader.swap();
  }

  /** Saves what is shown as a picture, as it is when no place is pointed at. @internal */
  protected async save(): Promise<void> {
    const drawing = this.drawing();
    const frame = this.frame();
    const legend = this.legendFor(null);
    const chart = this.group()?.nativeElement;
    if (!drawing || !frame || !legend || !chart) {
      return;
    }
    const view = this.view();
    this.hasFailed.set(false);
    const title = this.label() ?? this.texts().title;
    const file = await pictureOf(chart, { title, legend, drawing, frame });
    if (file) {
      wjGridDownload(file, `${this.fileName()}.png`);
    } else if (view === this.view()) {
      this.hasFailed.set(true);
    }
  }

  private legendFor(place: number | null): ChartLegend | null {
    const data = this.drawable();
    const look = { place, other: this.texts().other, locale: this.locale() };
    return data && legendOf(this.type(), data, look);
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
    const port = this.link.port();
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
    this.drawing();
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
      untracked(() => this.link.port()?.focusCell());
    }
  }

  private hasFocus(): boolean {
    return this.element.contains(focusedFrom(this.element));
  }
}
