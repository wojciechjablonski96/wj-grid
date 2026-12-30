import type { ColumnSpan } from '../logic/column-spans';
import type { Injector, Signal } from '@angular/core';
import type { CellFocus, GridPosition, HomeColumn, RowKeys } from '../logic/grid-navigation';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { ColumnReads } from './column-commands';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `GridFocus` reads of the grid and calls on other owners (ADR-0007). */
export interface FocusPort<T> {
  /** The app's own control edits the open cell: its panel may have focus elsewhere (#279, D9). */
  staysOpen(): boolean;
  readonly host: HTMLElement;
  readonly injector: Injector;
  /** What the body shows: the rows, or the slot of the state that replaces them. */
  readonly state: Signal<'error' | 'rows' | 'loading' | 'empty'>;
  /** A table, or one card per row (#328). */
  readonly layout: Signal<WjGridLayout>;
  /** The table column of a card's focus until the user moves; null without columns (#328, D9). */
  readonly homeColumn: Signal<HomeColumn | null>;
  /** The row keys of each section, in display order (#270). */
  readonly rowKeys: Signal<RowKeys>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved' | 'headerPlan'>;
  readonly gestures: Pick<GestureCommands, 'current' | 'tooltipSuppressed'>;
  readonly cellTooltip: Pick<
    TooltipCommands,
    'tooltipTarget' | 'showTooltip' | 'hideIfOpen' | 'isOpenElsewhere'
  >;
  activeAt(position: GridPosition): CellFocus;
  cellAt(row: number, column: number): HTMLElement | null;
  /** The columns the cell at a place stands for; `row` is the logical row (#288). */
  spanAt(row: number, column: number): ColumnSpan;
  /** The cell shown in place of the cards while there are none (#328, D8), else null. */
  stateCell(): HTMLElement | null;
  /** The element of a group cell: the fragment of `groupId` over `originColumnId`. */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
  /** The element of a drawn value: its cell, or its line in a card; else null (#882). */
  valueElement(row: number, columnId: string): HTMLElement | null;
  /** Whether the filter row is drawn (#273). */
  readonly filterRow: Signal<boolean>;
  /** The cell of a column in the filter row; null without the row. */
  filterCellOf(columnId: string): HTMLElement | null;
  /** The keys of the rows whose detail is open (#287). */
  readonly openDetails: Signal<ReadonlySet<unknown>>;
  /** Whether a logical row has its detail open. */
  hasOpenDetail(row: number): boolean;
  /** The cell of the detail of a logical row; null while it is not drawn. */
  detailCellAt(row: number): HTMLElement | null;
  /** Scrolls on in a detail that goes on out of view; `false` when it does not. */
  scrollDetail(cell: HTMLElement, direction: 1 | -1): boolean;
  /** The cell, group cell, filter cell or detail of this grid that contains `target`. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  isRtl(): boolean;
  /** Whether the last input in the grid was a key, not a press. */
  isLastInputKey(): boolean;
  /** Late-bound (`ViewMetrics`): the logical row PageUp or PageDown lands on from `row`. */
  pageTarget(row: number, direction: 1 | -1): number;
  /** Late-bound (`ViewMetrics`): whether logical row `row` stays in view as the data scroll. */
  inStuckRow(row: number): boolean;
}
