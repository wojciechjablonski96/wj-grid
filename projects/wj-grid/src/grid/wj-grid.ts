import { isControlColumn, withControlColumns } from '../core/logic/control-columns';
import { sanitizeCalculatedColumns } from '../core/logic/sanitize-calculated-columns';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  Signal,
  afterNextRender,
  ErrorHandler,
  afterEveryRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  contentChild,
  effect,
  inject,
  input,
  isDevMode,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { ChartPort } from '../core/contracts/chart-port';
import type { SelectableGroup } from '../core/contracts/row-selection-port';
import type { WjGridLazyChildren } from '../core/model/wj-grid-lazy-children';
import type { MenuContributor } from '../core/contracts/menu-contributor';
import type { MenuStatus } from '../core/contracts/menu-status';
import type { ViewMetrics } from '../core/contracts/view-metrics';
import { layoutFor } from '../core/logic/grid-layout';
import { WjGridIcon } from '../core/icon/wj-grid-icon';
import {
  CellFocus,
  GridPosition,
  HomeColumn,
  cardFocusAt,
  cellFocusAt,
  rowOfFocus,
} from '../core/logic/grid-navigation';
import { dataIndexOf, lastRow, placeOf, rowOf } from '../core/logic/row-sections';
import { fragmentKeyOf } from '../core/logic/group-navigation';
import { hasCtrlMetaOrAlt } from '../core/logic/key-modifiers';
import { usableWidth } from '../core/logic/resize-width';
import { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { type RunCell, RowRuns } from './row-runs';
import { type ColumnSpan, isInSpan, spanOver } from '../core/logic/column-spans';
import { ColumnSpans } from './column-spans';
import type { WjGridLayout } from '../core/model/wj-grid-layout';
import { WjGridColumn } from '../core/angular/wj-grid-column';
import { WjGridPin } from '../core/model/wj-grid-column-base';
import { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type { WjGridCombinedFilter } from '../core/model/wj-grid-combined-filter';
import type { WjGridCalculatedColumn } from '../core/model/wj-grid-calculated-column';
import type { WjGridPivot } from '../core/model/wj-grid-pivot';
import type { WjGridColumnFilter } from '../core/model/wj-grid-filter';
import type { WjGridClass } from '../core/model/wj-grid-class';
import { WjGridIntl } from '../core/angular/wj-grid-intl';
import { type CellPlace, isSameRange } from '../core/logic/cell-range';
import type { WjGridCellRange } from '../core/model/wj-grid-cell-range';
import { CellSelection } from '../features/cell-selection/cell-selection';
import type { CellDragPort } from '../core/contracts/range-drag-port';
import type { RowBounds } from '../core/contracts/row-drag-port';
import { FOCUS_CELLS, isDetail, isOnFillHandle } from '../core/logic/grid-widgets';
import { ENCLOSING_DETAIL, type EnclosingDetail } from '../core/contracts/enclosing-detail';
import type { RowSection } from '../core/logic/row-sections';
import type { WjGridRowsMove } from '../core/model/wj-grid-rows-move';
import type { WjGridCellsChange } from '../core/model/wj-grid-cells-change';
import { CellCommands } from '../features/cell-selection/cell-commands';
import { CellClipboard } from '../features/cell-selection/cell-clipboard';
import type { WjGridRowEditEnd } from '../core/model/wj-grid-row-edit-end';
import { RowEditing } from '../features/editing/row-editing';
import { CellHistory } from '../features/history/cell-history';
import { CellClear } from '../features/cell-selection/cell-clear';
import { CellFill } from '../features/cell-selection/cell-fill';
import { PointerCells } from '../features/cell-selection/pointer-cells';
import { RangeDrag } from '../features/cell-selection/range-drag';
import { RowMarks } from '../features/cell-selection/row-marks';
import type {
  WjGridRowSelection,
  WjGridSelectAllRows,
  WjGridTreeSelection,
} from '../core/model/wj-grid-row-selection';
import { WjGridSortKey } from '../core/model/wj-grid-sort';
import type { WjGridState } from '../core/model/wj-grid-state';
import { CardText } from '../features/cards/card-text';
import { WjGridCard } from '../features/cards/wj-grid-card';
import { RowDetailCell } from '../features/row-detail/row-detail-cell';
import { RowDrag } from '../features/row-moving/row-drag';
import { RowMoving } from '../features/row-moving/row-moving';
import { RowExchange } from '../features/row-moving/row-exchange';
import { RowExchanges } from '../core/services/row-exchanges';
import type { WjGridRowExchange, WjGridRowsReceive } from '../core/model/wj-grid-row-exchange';
import { RowDetailToggle } from '../features/row-detail/row-detail-toggle';
import { WjGridRowDetail } from '../features/row-detail/wj-grid-row-detail';
import { WjGridFullWidthRow } from '../features/full-width-row/wj-grid-full-width-row';
import { FindPlaces } from './find-places';
import { ChartReads } from './chart-reads';
import { GridChart } from './grid-chart';
import { NotePlaces } from './note-places';
import { CalculatedPlaces } from './calculated-places';
import { FormulaPlaces } from './formula-places';
import { unwrap } from './given-values';
import { FullWidthRows } from './full-width-rows';
import { WjGridMenu } from '../features/menu/wj-grid-menu';
import { WjGridColumnChooser } from '../features/column-chooser/wj-grid-column-chooser';
import { WjGridApi } from '../core/angular/wj-grid-api';
import { type BodyState, FILTER_ROW_HEIGHT, GridView } from './grid-view';
import { warnWithoutComponents } from './component-warnings';
import { LateBound } from './late-bound';
import { ColumnModel } from './column-model';
import { GridColumns } from './grid-columns';
import { PivotPlaces } from './pivot-places';
import { GridState } from './grid-state';
import { RowModel } from './row-model';
import { RowNumbers } from './row-numbers';
import { ViewTable } from './view-table';
import { GridPager } from './grid-pager';
import { ContentQueue } from './content-queue';
import { RemoteLink } from './remote-link';
import { remotePortOf } from '../core/services/remote-ports';
import type { WjGridRemoteRows } from '../core/angular/wj-grid-remote-rows';
import { WjGridLoadStrip } from '../features/pagination/wj-grid-load-strip';
import { RowSelection } from '../features/selection/row-selection';
import { GridPanel } from './grid-panel';
import { outsideAction } from './outside-action';
import { GridSortControl } from './grid-sort-control';
import { GridStatus } from './grid-status';
import { BlockHeight } from './block-height';
import { MeasuredRow } from './measured-row';
import { RowDetails } from './row-details';
import { RowLayout } from './row-layout';
import { DetailScroll } from './detail-scroll';
import { RowMeasure } from './row-measure';
import { warnInDevMode } from './dev-warnings';
import { scrolledSpan, shownHeight } from '../core/logic/shown-height';
import { LayoutSwitch } from './layout-switch';
import { RowAnchoring } from './row-anchoring';
import { GridFocus } from '../features/focus/grid-focus';
import { CellFlash, type FlashRow } from './cell-flash';
import type { PinnedItem, PinnedRowEntry } from './pinned-row-entry';
import { ContentLoads } from '../features/content-gap/content-loads';
import { GapRows } from '../features/content-gap/gap-rows';
import { RowGrouping } from '../features/row-grouping/row-grouping';
import { WjGridContentGap } from '../features/content-gap/wj-grid-content-gap';
import { StuckGroups } from '../features/row-grouping/stuck-groups';
import { ChildLoads } from '../features/tree/child-loads';
import { TreeToggle } from '../features/tree/tree-toggle';
import type { TreeRow } from '../core/logic/row-tree';
import { WjGridRowGroupLabel } from '../features/row-grouping/wj-grid-row-group-label';
import type { WjGridRowGroupLabelContext } from '../core/model/wj-grid-row-group-label-context';
import { GroupEnd } from '../core/logic/group-end';
import { GroupFooter } from '../core/logic/group-footer';
import type { TotalRow } from '../core/logic/total-row';
import { sanitizePivot } from '../core/logic/pivot-model';
import {
  type DataItem,
  type GapItem,
  type GroupItem,
  GroupRow,
  isAppRow,
  isGap,
} from '../core/logic/group-rows';
import { ClickGate } from './click-gate';
import { GestureList } from './gestures';
import { KeyRouter } from './key-router';
import { GridAnnouncer } from '../core/services/grid-announcer';
import { registerGridPorts } from '../core/services/grid-ports';
import { CellTooltip } from '../features/tooltip/cell-tooltip';
import { ColumnResizing } from '../features/resizing/column-resizing';
import { MoveMode } from '../features/reordering/move-mode';
import { ColumnDrag } from '../features/reordering/column-drag';
import { WjGridDraggedColumn } from '../features/reordering/wj-grid-dragged-column';
import { WjGridDragLabel } from '../features/row-moving/wj-grid-drag-label';
import { CellErrors } from '../features/validation/cell-errors';
import { errorOf } from '../core/logic/cell-validation';
import { isDateField } from '../core/logic/focus-target';
import { scrollToNearest } from '../core/logic/scroll-to-nearest';
import { focusedFrom } from '../core/logic/shadow-root';
import { WjGridCellMessage } from '../features/editing/wj-grid-cell-message';
import { CellEditing } from '../features/editing/cell-editing';
import { WjGridCellEditor } from '../features/editing/wj-grid-cell-editor';
import { WjGridOptionSearch } from '../features/editing/wj-grid-option-search';
import { AppHeaderItems } from '../features/menu/app-menu-items';
import { CellMenuState } from '../features/menu/cell-menu-state';
import { MenuPress } from '../features/menu/menu-press';
import type { WjGridCellMenu, WjGridHeaderMenu } from '../core/model/wj-grid-menu';
import { HeaderMenuState } from '../features/menu/header-menu-state';
import { FilterDialogState } from '../features/filtering/filter-dialog-state';
import { CombinedFiltering, combinedFilterColumn } from '../features/filtering/combined-filtering';
import { GridFiltering } from '../features/filtering/grid-filtering';
import { QuickFiltering } from '../features/filtering/quick-filtering';
import { WjGridFilterCell } from '../features/filtering/wj-grid-filter-cell';
import { WjGridFilterDialog } from '../features/filtering/wj-grid-filter-dialog';
import { ColumnChooserState } from '../features/column-chooser/column-chooser-state';
import { ColumnPinning } from '../features/pinning/column-pinning';
import { GridSorting } from '../features/sorting/grid-sorting';
import { GroupCollapsing } from '../features/collapsing/group-collapsing';
import { ColumnWindow } from './column-window';
import { DataScroll } from './data-scroll';

/** How much room a row takes: the row height is fixed per density. */
export type WjGridDensity = 'compact' | 'comfortable' | 'spacious';

/** Row heights in rem; the header row too, unless a header has a menu (HEADER_MIN_HEIGHT). */
const ROW_HEIGHT: Record<WjGridDensity, number> = {
  compact: 2,
  comfortable: 2.5,
  spacious: 3.5,
};

/** The least height of a card, in rem: 48 px at a 16 px root, a target for a finger (#328, D6). */
const CARD_MIN_HEIGHT = 3;

/** The height taken for a card before one is measured, in rem: its padding, and per column. */
const CARD_GUESS = { padding: 1, column: 1.5 };

/** Per-grid ids for the elements that describe sortable and resizable headers. */
let nextGridId = 0;

/**
 * The data grid. Rows take the height of the density, or each its own with `rowMinHeight`, or
 * the height of their content while a column has `wrap`; only the rows in view (plus a few) are
 * in the DOM, so the number of rows does not matter. The header stays at the top while the body
 * scrolls; the grid scrolls inside its own box, so give it a height. Its width comes from its parent too
 * (`contain: inline-size`), so a column's `hideBelow` cannot feed back into the width: in a flex
 * row give it `flex: 1` or a width.
 *
 * It is a WAI-ARIA `grid` with a single Tab stop: arrows, Home/End, Ctrl+Home/End and
 * PageUp/PageDown move between cells over all rows, rendered or not (Cmd counts as Ctrl). Give it
 * an accessible name with `ariaLabel` or `ariaLabelledby`: an `aria-label` written on
 * `<wj-grid>` itself does not name the grid. Set `rowId` so focus follows a row when the data
 * changes.
 *
 * A column with `sortable` sorts: Enter or a click on its header sorts by it alone (again:
 * reversed); Shift+Enter or Shift+click adds it as a further key (again: reversed, then removed).
 * The sort is the two-way `sort` model; sorts made from the header are announced, and each
 * sortable header describes the keys to screen readers. A sortable or resizable header has a
 * menu (the glyph at its end, Alt+ArrowDown, Shift+F10 or ContextMenu): its sort items sort,
 * reverse, add or remove a key with any pointer, and its caption names the whole sort, keys on
 * hidden columns included.
 *
 * A column with `resizable` has a handle on the trailing edge of its header: drag it with a mouse
 * or a pen, or click it and then click in the header row to place the edge. Ctrl+Enter (Cmd+Enter
 * on macOS) on the header enters the same resize mode: the arrows change the width (Shift: by
 * 4 rem), Home goes to the minimum, End fits the column to its header and rendered cells, Enter or
 * Tab confirms, Delete resets to the declared width and Escape cancels. A double-click on the
 * handle fits and confirms. The result is the two-way `widths` model.
 *
 * A resizable header also has a menu: its glyph, or
 * Alt+ArrowDown, Shift+F10 or the ContextMenu key, opens it. It resizes, fits, resets the column's
 * width or every column's; on a touch screen it is the way to resize.
 *
 * States are content slots: project an element with `wjGridEmpty`, `wjGridLoading` or
 * `wjGridError` and the grid shows it when it applies. All three are created with the grid, shown
 * or not.
 *
 * `pinnedTopRows` and `pinnedBottomRows` stay below the header and at the bottom while the data
 * rows scroll: targets, totals. They take the same columns and keyboard, are never sorted, and are
 * drawn only while the grid has data rows.
 *
 * Below a width of `cardBelow` rem each row is a card instead: the app's `wjGridCard` template, or
 * the row's columns as a list of names and values. Cards have no header, so nothing in them sorts:
 * place a `wj-grid-sort-control`, or a control of your own shown while `layout()` is `'cards'`.
 *
 * `rowClass` and `cellClass` add classes you style from global styles; striping and hover
 * use component styles of low weight, so a class selector there wins.
 */
@Component({
  selector: 'wj-grid',
  imports: [
    NgTemplateOutlet,
    BlockHeight,
    CardText,
    MeasuredRow,
    RowDetailCell,
    WjGridColumnChooser,
    WjGridFilterCell,
    WjGridFilterDialog,
    WjGridCellEditor,
    WjGridOptionSearch,
    WjGridCellMessage,
    WjGridContentGap,
    WjGridIcon,
    WjGridLoadStrip,
    WjGridDraggedColumn,
    WjGridDragLabel,
    WjGridMenu,
  ],
  templateUrl: './wj-grid.html',
  styleUrls: [
    './wj-grid.scss',
    './wj-grid-header-controls.scss',
    './wj-grid-selection.scss',
    './wj-grid-row-groups.scss',
    './wj-grid-tree.scss',
    './wj-grid-row-detail.scss',
    './wj-grid-row-runs.scss',
    './wj-grid-full-width-row.scss',
    './wj-grid-row-moving.scss',
    './wj-grid-row-numbers.scss',
    './wj-grid-cell-range.scss',
    './wj-grid-cell-error.scss',
    './wj-grid-cell-changed.scss',
    './wj-grid-cell-flash.scss',
    './wj-grid-find-marks.scss',
    './wj-grid-sort.scss',
    './wj-grid-groups.scss',
    './wj-grid-pinned-rows.scss',
    './wj-grid-cards.scss',
    './wj-grid-text-direction.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // The scrolling box is never a Tab stop of its own (Chromium makes one of a scroll container
    // without tabbable content); focus on it is forwarded to the active cell.
    tabindex: '-1',
    '[class.striped]': 'striped()',
    '[attr.data-wj-grid-no-stop]': "canHaveTabStop() ? null : ''",
    '[class.wj-grid-dragging]': 'columnModel.draft()?.inMode === false',
    '[class.wj-grid-moving-column]': 'drag.isDragging()',
    '[class.wj-grid-reorders-columns]': 'canDragColumns()',
    '[class.wj-grid-moving-row]': 'rowDrag.isActive()',
    '[class.wj-grid-takes-rows]': 'rowExchanging.isAimedAt()',
    '[class.wj-grid-marking]': 'rangeDrag.isActive() || fill.isActive()',
    // A finger was the last pointer on the grid: the menu glyph and items take 48 px targets, and
    // handles take no presses.
    '[class.wj-grid-touch]': 'touchPointer()',
    // A finger held on a cell opens its menu, and must not mark its text (#278).
    '[class.has-cell-menu]': 'hasMenuOfCells()',
    // Rows of given heights sit one after another in the body, cells top-aligned (#268); rows
    // sized by their content grow with it.
    '[class.variable-rows]': "rowLayout.mode() !== 'fixed'",
    '[class.content-rows]': "rowLayout.mode() === 'content'",
    // As tall as its rows: the page scrolls, not the grid (#268, D9).
    '[class.grow-with-rows]': 'growWithRows()',
    '[class.top-unstuck]': 'topUnstuck()',
    '[class.bottom-unstuck]': 'bottomUnstuck()',
    '[class.has-stuck-groups]': 'stuckGroups.most() > 0',
    '[class.active-in-stuck-row]': 'focus.isInStuckRow()',
    // The heights of the stuck blocks, for the scroll padding of the host and the scroll margin of
    // their cells (#270, D9), in wj-grid-pinned-rows.scss. None in a grid that grows with its rows:
    // the page scrolls, and nothing is stuck to the host.
    '[style.--wj-grid-top-block-internal.rem]': 'growWithRows() ? 0 : topBlockHeight()',
    '[style.--wj-grid-bottom-block-internal.rem]': 'growWithRows() ? 0 : bottomBlockHeight()',
    // A revealed cell is beside the stuck columns, never under them (WCAG 2.4.11).
    '[style.--wj-grid-label-width-internal.rem]': 'labelWidth()',
    '[style.scroll-padding-inline-start.rem]': 'stuckSides().start',
    '[style.scroll-padding-inline-end.rem]': 'stuckSides().end',
    '(scroll)': 'onScroll()',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'onFocusIn($event)',
    '(focusout)': 'onFocusOut($event)',
    '(dblclick)': 'onDoubleClick($event)',
    // Delegated: pointerenter and pointerleave do not bubble.
    '(pointerover)': 'cellTooltip.onPointerOver($event)',
    '(pointerout)': 'cellTooltip.onPointerOut($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(mousedown)': 'onMouseDown($event)',
    '(click)': 'onClick($event)',
    '(contextmenu)': 'menuPress.onContextMenu($event)',
  },
})
export class WjGrid<T = unknown> implements OnInit {
  // ----- Inputs, models and outputs -----

  /** The declared columns; the display order is `order`. */
  readonly columns = input.required<readonly WjGridColumn<T>[]>();

  /**
   * The column groups: named headers over the columns that name them in `columnGroup`, nested
   * through `parent`. A group is drawn over its shown columns only, once per piece when a moved
   * or pinned column cuts it. None by default.
   */
  readonly columnGroups = input<readonly WjGridColumnGroup[]>([]);

  /**
   * The rows: an array, or a signal of one. When some change, give a new array where the others are
   * the same objects (`wjGridChangeRows`): what the user sees and marks stays, and only those are
   * sorted again (#282).
   */
  readonly rows = input.required<readonly T[] | Signal<readonly T[]>>();

  /**
   * Rows that stay at the top, below the header, while the data rows scroll: a row of targets, of
   * the previous period. Drawn with the same columns, in this order, never sorted, and only while
   * the grid has data rows. Keep them few: they are always rendered and take height from the data
   * rows. Give them keys with `rowId`, so a focused cell stays when the list is replaced.
   * On a grid too low for the header, these rows and one data row, the header and these rows
   * scroll with the data instead, and the host has the class `top-unstuck`.
   */
  readonly pinnedTopRows = input<readonly T[] | Signal<readonly T[]>>([]);

  /**
   * Rows that stay at the bottom while the data rows scroll, such as totals. As `pinnedTopRows`.
   * On a grid too short for the header, the top rows, the bottom rows and one data row, the bottom
   * rows follow the last data row instead, and the host has the class `bottom-unstuck`.
   */
  readonly pinnedBottomRows = input<readonly T[] | Signal<readonly T[]>>([]);

  /**
   * The identity of a row, stable across updates, so a row keeps its focus and its place when the
   * data is replaced. Without it a row is identified by the object itself.
   */
  readonly rowId = input<(row: T) => string | number>();

  /**
   * The row height. On touch screens prefer `spacious` (3.5 rem, 56 px at a 16 px root), so a
   * row is a comfortable target for a finger.
   */
  readonly density = input<WjGridDensity>('comfortable');

  /**
   * A row's minimum height in rem, from the row; without it every row takes the height of the
   * density. A value that is not a finite number, or is below the density's height, gives that
   * height. Called once per row while the function and the row objects stay the same, so pass a
   * stable function and keep it cheap.
   */
  readonly rowMinHeight = input<(row: T) => number>();

  /**
   * Whether the grid is as tall as its rows: every row is rendered, and the page scrolls instead
   * of the grid, so the header scrolls away with the rows. Columns wider than the grid still
   * scroll inside it, with the scroll bar below the last row. Do not also set a height: the grid
   * would scroll inside it with every row rendered. For short tables: in dev mode, a warning
   * names a row count too large to render at once.
   */
  readonly growWithRows = input(false, { transform: booleanAttribute });

  /**
   * The width of the grid, in rem, below which each row is a card; without it the grid is always a
   * table. The grid's own width counts, not the page's, as for a column's `hideBelow`. A value
   * that is not a finite number above zero is ignored.
   */
  readonly cardBelow = input<number>();

  /** Alternate row backgrounds. */
  readonly striped = input(false, { transform: booleanAttribute });

  /** The rows are being loaded. Shows the `wjGridLoading` slot while there are no rows yet. */
  readonly loading = input(false, { transform: booleanAttribute });

  /**
   * The rows of a server, made with `wjGridRemoteRows`; give its `rows` to `rows` too. The server
   * then sorts, filters and pages: the grid asks it for the page it shows, says while it waits,
   * and offers to try again after a failure, below the `wjGridError` slot. Without a
   * `wj-grid-paginator` the next rows come as the user nears the end. `rowFilter` does nothing.
   *
   * @example `<wj-grid #grid [rows]="shifts.rows" [remote]="shifts" … />`
   */
  readonly remote = input<WjGridRemoteRows<T>>();

  /** The load failed. Shows the `wjGridError` slot instead of the rows. */
  readonly error = input(false, { transform: booleanAttribute });

  /**
   * The sort, primary key first; two-way (`[(sort)]`). Keys of a column that is not in `columns`
   * or not sortable, and repeated keys, are kept but have no effect. Only a sort made from the
   * header or from a `wj-grid-sort-control` is announced, so setting it (a restored view) is silent.
   */
  readonly sort = model<readonly WjGridSortKey[]>([]);

  /**
   * The filters, by column id; two-way (`[(filters)]`). A row is shown when it passes the filter of
   * every `filterable` column, hidden ones included. An entry of another column, and a condition
   * that is not finished or does not fit the column's type, are kept and have no effect. The
   * paginator counts the rows that pass; pinned rows are not filtered. A write by the app is not
   * announced and stays on the page shown.
   *
   * @example `{ name: { conditions: [{ operator: 'contains', value: 'ann' }] } }`
   */
  readonly filters = model<Readonly<Record<string, WjGridColumnFilter>>>({});

  /**
   * A filter across columns: conditions joined by "and" or "or", in groups; two-way
   * (`[(combinedFilter)]`), `null` for none. A row is shown when it passes this filter and those of
   * the columns. A condition on a column that is not in `columns` or not `filterable`, that is not
   * finished, or that does not fit the column's type is kept and has no effect. The header does
   * not show this filter: give the user a way to see and remove it. A write by the app is not
   * announced and stays on the page shown.
   *
   * @example `{ join: 'or', items: [{ columnId: 'age', operator: 'greaterThan', value: 60 }] }`
   */
  readonly combinedFilter = model<WjGridCombinedFilter | null>(null);

  /**
   * The quick filter; two-way (`[(quickFilter)]`). A row shows when each of its words is in the
   * text of some column, whatever the case and the accents: "rossi night" finds Ada Rossi's night
   * shift. Place a `wj-grid-quick-filter` next to the grid for a field that writes it, or bind
   * your own: then the page and what screen readers hear are yours. Columns opt out with their
   * own `quickFilter`.
   */
  readonly quickFilter = model('');

  /**
   * A filter of the app's own, on top of the user's: a row shows when it returns `true`. Signals
   * it reads run it again when they change; it must not write any. Bind a field, not a method
   * call or a function made in the template, which would run on every render. It is not part of
   * the state, and the grid does not announce its result: read `filteredRowCount`.
   */
  readonly rowFilter = input<(row: T) => boolean>();

  /**
   * Whether a row under the header has a field for each `filterable` column: a text it contains, a
   * number or a day it is, or a boolean. It filters while the user types; the header menu's dialog
   * has the other filters. Not in cards. Off by default.
   */
  readonly showFilterRow = input(false, { transform: booleanAttribute });

  /**
   * Lets the user select rows: one, or any number. Space selects the row of the active cell,
   * Shift+Space and Shift with the up and down arrows a range, Ctrl+A every row that passes the
   * filters, on every page. Off by default. Pinned rows cannot be selected.
   */
  readonly rowSelection = input<WjGridRowSelection>();

  /**
   * The keys of the selected rows, in the order they were selected; two-way (`[(selectedKeys)]`).
   * A key is the row's `rowId`, else the row object, so give `rowId` to keep the selection when the
   * data is replaced. Selected rows that a filter hides stay in it, and so do keys no row has:
   * before you act on it, show how many there are. With `rowSelection="single"` only the first key
   * that has a row counts. It is not part of `WjGridState`; a write by the app is not announced.
   */
  readonly selectedKeys = model<readonly unknown[]>([]);

  /**
   * A click on a cell selects its row alone, Ctrl+click (Cmd+click) adds or removes it, and
   * Shift+click selects a range. A click on a link, a button or a field in the cell selects
   * nothing. Read only with `rowSelection`. Off by default: a click also starts marking text.
   */
  readonly selectOnClick = input(false, { transform: booleanAttribute });

  /**
   * The menu a right click, a finger held, Shift+F10 or the ContextMenu key opens on a data cell of
   * the table: a function that returns your items for it, or `true` for the grid's own only:
   * Edit on a cell the user can change, Move row with `moveRows`, "Move to {label}" with
   * `rowExchange`, and with `cellSelection` Copy, Paste, Fill down and Select up to here. `false`,
   * the default, leaves the browser's menu, but on the handle that moves a row; the browser's also
   * stays on links and other widgets of a cell, and where there are no items. Cards have no such
   * menu, but for moving rows: put buttons in their template.
   *
   * ```ts
   * readonly cellMenu: WjGridCellMenu<Shift> = ({ row }) => [
   *   { label: 'Delete', disabled: row.locked, run: () => this.remove(row) },
   * ];
   * ```
   */
  readonly cellMenu = input<WjGridCellMenu<T> | boolean>(false);

  /**
   * Your items for a column, at the end of its header menu; with any, the column has a menu. It is
   * asked for every column when the header is drawn: keep it quick.
   */
  readonly headerMenu = input<WjGridHeaderMenu>();

  /**
   * The user can mark a rectangle of cells: Shift with the arrow, Home, End and Page keys, Ctrl+A,
   * a drag of the mouse and Shift+click; Escape ends it. Only data rows of the page and only in a
   * table, not in cards. A drag over several cells then marks cells, not text. Off by default.
   */
  readonly cellSelection = input(false, { transform: booleanAttribute });

  /**
   * Emits the marked cells after each change by the user, once at the end of a drag, and again when
   * their row objects are replaced; `null` when there is no range any more, or it has only cells of
   * group rows. The range ends when
   * the active cell moves without Shift, and when the rows of the page or the shown columns change.
   */
  readonly cellRangeChange = output<WjGridCellRange<T> | null>();

  /**
   * Emits what the user wants changed in the `editable` cells, once per action: Ctrl+D or the handle of
   * the marked cells repeats their values over the rows below, Ctrl+V pastes on them, Delete empties them, and Enter, F2, a double click or typing
   * edits one cell. The grid changes no row: write the values to your rows and pass them back, and
   * give it `rowId` when that makes new row objects. It has announced the change by then, so tell
   * the user when you refuse it.
   */
  readonly cellsChange = output<WjGridCellsChange<T>>();

  /**
   * Ctrl+Z takes back the last change of cells the user made here, and Ctrl+Y or Ctrl+Shift+Z does it
   * again; buttons call `undo()` and `redo()` of the grid's API. The grid asks for the values with
   * `cellsChange`. A cell that has another value since stays as it is. The last 100 changes are
   * kept until `clearHistory()`, which to call too when you refuse a change; give `rowId`, or a changed row that is a new object is not found. Off by default.
   */
  readonly undo = input(false, { transform: booleanAttribute });

  /**
   * Whether the user is done with a row is of interest: `rowEditEnd` then says it, and Escape gives
   * the changes of the active row up. Off by default.
   */
  readonly rowEditing = input(false, { transform: booleanAttribute });

  /**
   * With `rowEditing`, emits each row the user changed once they are done with it, to save it: when
   * another row becomes active or focus leaves the grid, after you wrote the last `cellsChange`. `isKept` is `false`
   * after Escape. Undo changes rows too. Rows that one action changed end together. Give `rowId`.
   */
  readonly rowEditEnd = output<WjGridRowEditEnd<T>>();

  /**
   * Whether a cell has a change that is not saved yet, as `isChanged` of a `wjGridDraft` tells: it
   * gets a mark at its corner, and a card the word. Asked for each drawn cell, so keep it quick.
   */
  readonly isCellChanged = input<(row: T, columnId: string) => boolean>();

  /**
   * Shows which values change under the user's eyes: such a cell gets a tint that fades within a
   * second (#284). It compares the row objects drawn for the same `rowId`, which it needs; a row
   * changed in place is not seen. What the user changed does not flash, nor do rows that come, a
   * sort or another page. Nothing is announced: say what matters yourself.
   */
  readonly flashChanges = input(false, { transform: booleanAttribute });

  /**
   * Ids of the columns to group the rows by, the outermost first; two-way (`[(groupBy)]`), as the
   * user groups by a `groupable` column from its header menu (#285). Other ids are kept and do
   * nothing; with `remote` nothing does.
   */
  readonly groupBy = model<readonly string[]>([]);

  /**
   * The groups of rows the user opened (`true`) or closed, by their path of values; two-way. The
   * others are as `rowGroupsOpenByDefault` says.
   */
  readonly openRowGroups = model<Readonly<Record<string, boolean>>>({});

  /**
   * The columns that people calculate from the others, after those of `columns`; two-way
   * (#886). They are there with a `wj-grid-calculated-columns` next to the grid, which calculates
   * them. An entry without its three texts, or with the `id` of one before it, is left out, and so
   * are those after the first 50.
   */
  readonly calculatedColumns = model<readonly WjGridCalculatedColumn[]>([]);

  /**
   * The rows as a pivot (#888): what is in its columns and in its cells; two-way, `null` without
   * one. In its rows are the groups of `groupBy`. It needs a `wj-grid-pivot` next to the grid. With
   * `remote`, only a `wjGridRemotePivot` makes one (#889); with `parentId`, it does nothing.
   */
  readonly pivot = model<WjGridPivot | null>(null);

  /** Whether groups of rows are open until the user closes them. */
  readonly rowGroupsOpenByDefault = input(true, { transform: booleanAttribute });

  /**
   * Whether an open group has a row with its totals under its rows; the group row then shows them
   * only while the group is closed. Without a column with an `aggregate` there is none.
   */
  readonly rowGroupFooters = input(false, { transform: booleanAttribute });

  /**
   * Whether a group row has a checkbox that selects its rows, with `rowSelection="multiple"`.
   * `selectedKeys` never holds a group, only the keys of its rows.
   */
  readonly rowGroupSelection = input(true, { transform: booleanAttribute });

  /**
   * What selecting a row of a tree selects, with `rowSelection="multiple"`: the row with all those
   * under it that pass the filters, or with `'self'` the row alone.
   */
  readonly treeSelection = input<WjGridTreeSelection>('descendants');

  /**
   * The `rowId` of the parent of a row, `null` or `undefined` at the top: the rows are then a tree
   * whose rows open and close (#286). It needs `rowId`. Rows are sorted among those with the same
   * parent; one that passes a filter shows with those above it. Not with `remote` or `groupBy`.
   */
  readonly parentId = input<(row: T) => string | number | null | undefined>();

  /**
   * The rows of a tree the user opened (`true`) or closed, by `rowId`; two-way. The others are as
   * `rowsOpenByDefault` says. Not in `getState()`, as it is about the data: save it with them.
   */
  readonly openRows = model<Readonly<Record<string, boolean>>>({});

  /** Whether the rows of a tree are open until the user closes them. */
  readonly rowsOpenByDefault = input(false, { transform: booleanAttribute });

  /**
   * The rows of a tree that load those under them, into the app's `rows`, when the user opens them;
   * never from `openRows`, `rowsOpenByDefault` or the API (#286). Until then such a row shows closed.
   */
  readonly lazyChildren = input<WjGridLazyChildren<T>>();

  /**
   * The rows whose detail is open (`true`), by `rowId`; two-way (#287). Their `wjGridRowDetail`
   * template is shown under them. Keys of rows that are gone are kept. Not in `getState()`, as it is
   * about the data: save it with them.
   */
  readonly openRowDetails = model<Readonly<Record<string, boolean>>>({});

  /**
   * Whether a data row is one cell as wide as the grid, as a notice between the others (#288): its
   * content is the `ng-template[wjGridFullWidthRow]` of the grid, without which this does nothing.
   *
   * It is a row as the others: it is sorted, filtered, grouped, paged and counted with them, by the
   * values its columns have. Give it those that put it in its place. It cannot be selected, edited,
   * filled or copied, and has no detail. A key of such a row in `selectedKeys` stays there. It does nothing with `parentId`, nor for pinned rows. Asked
   * often, so keep it quick; it may read signals.
   */
  readonly isFullWidthRow = input<(row: T) => boolean>();

  /** Which rows have a detail (#287); every row without it. */
  readonly hasRowDetail = input<(row: T) => boolean>();

  /**
   * What the header's checkbox, Ctrl+A and `selectAll()` take: the rows that pass the filters, or
   * with `'all'` every row, those the filters hide too. With `remote` it is always the first.
   */
  readonly selectAllRows = input<WjGridSelectAllRows>('filtered');

  /**
   * Widths set by resizing, in rem, by column id; two-way (`[(widths)]`). An entry overrides the
   * column's `width`, `flex`, `minWidth` and `maxWidth` and is shown clamped to the column's
   * bounds; the grid never writes the clamped value back. Entries of hidden or unknown columns,
   * and of columns that are not resizable, are kept and have no effect; a value that is not a
   * finite number above zero is ignored. The grid writes the model once per finished resize; a
   * write by the app is not announced. Wide entries make a narrow grid scroll sideways; when every
   * shown column is resized and they add up to less than the grid, the space left stays empty at
   * the end of the rows.
   */
  readonly widths = model<Readonly<Record<string, number>>>({});

  /**
   * The display order, as column ids; two-way (`[(order)]`). `[]` means the declared order of
   * `columns`. Unknown ids are kept and have no effect; of repeated ids the first wins. A declared
   * column missing from it goes after its nearest declared predecessor that is in it, else before
   * its nearest declared successor that is in it, else at the end; a column removed and declared
   * again finds its old entry, which wins. The grid never writes it on load or when `columns`
   * changes, so with `[]` a change of `columns` applies at once. An order that splits a kept
   * column group (`keepTogether`) is shown with the group in one run, and the first confirmed
   * move writes that gathered order (#447).
   */
  readonly order = model<readonly string[]>([]);

  /**
   * The user's choice of shown and hidden columns, by column id; two-way (`[(visibility)]`).
   * `{}` means each column's declared `visible`. Entries of unknown columns, and of columns that
   * are not `hideable` or always shown, are kept and have no effect. A column's `hideBelow`
   * wins: a column too wide for the grid stays hidden whatever its entry says.
   */
  readonly visibility = model<Readonly<Record<string, boolean>>>({});

  /**
   * The user's pinned columns, by column id; two-way (`[(pinning)]`). `{}` means each column's
   * declared `pinned`; `'none'` unpins a column declared pinned. Read only with `pinColumns`.
   * Entries of unknown columns, and values that are not a side, are kept and have no effect.
   * Pinning never writes `order`, and moves never write `pinning`: a column moves only among the
   * columns of its side. The grid never writes it on load, nor when the pinned columns pause on a
   * narrow grid.
   */
  readonly pinning = model<Readonly<Record<string, WjGridPin>>>({});

  /**
   * The user's open and closed groups, by group id; two-way (`[(openColumnGroups)]`). `{}` means
   * each group's declared `openByDefault`. Read only for a group the user can open and close: one
   * with a column or a child group whose `showWhen` is not `'always'`, and whose either state
   * keeps one of them shown. The grid writes it once per toggle, never on load; Reset columns
   * clears it. Entries of unknown groups are kept and have no effect.
   */
  readonly openColumnGroups = model<Readonly<Record<string, boolean>>>({});

  /**
   * A saved state to show on the first render (#266): each field it holds is written to its
   * model before the grid renders; absent fields leave the models as bound. Read once: a later
   * value is ignored (use `WjGridApi.setState`). Malformed fields and entries are dropped, with a
   * warning in development. A field wins over a bound model that is not empty.
   */
  readonly initialState = input<WjGridState>();

  /**
   * Emits the whole state once after each user action that changed it (a sort, a resize, a
   * move, a pin, a chooser change, a group toggle), however many models it wrote. Never emitted
   * for `initialState`, `setState` or the app's own bindings.
   */
  readonly stateChange = output<WjGridState>();

  /** The user can move columns. Off by default. */
  readonly reorderColumns = input(false, { transform: booleanAttribute });

  /**
   * The rows the user may move (#289): `true`, or those the function says. The grid moves none: it
   * emits `rowsMove`, and the app writes `rows`. Give it a column of handles (`rowHandle`), or
   * `cellMenu`, whose menu has "Move row". It needs `rowId`. Rows do not move while a sort is in
   * effect, nor pinned or full-width ones. In groups they go to another one when they may have its
   * value; in a tree with all that is under them, also under another row.
   */
  readonly moveRows = input<
    boolean | ((row: T) => boolean),
    boolean | string | ((row: T) => boolean)
  >(false, {
    transform: (value) => (typeof value === 'function' ? value : booleanAttribute(value)),
  });

  /** Where the user wants rows to go (see `moveRows`); `wjGridMoveRows` gives the new rows. */
  readonly rowsMove = output<WjGridRowsMove<T>>();

  /**
   * Lets the user give rows to the other grids with the same `group`, and get theirs (#289): dragged by
   * their handle, or with "Move to {label}" in the menu of the row. The grid that gets them emits
   * `rowsReceive`. Without `moveRows` rows keep their order here; a function there also says which of
   * them can go. It needs `rowId` to give rows.
   */
  readonly rowExchange = input<WjGridRowExchange>();

  /** Rows of another grid that the user wants here (see `rowExchange`): write both lists. */
  readonly rowsReceive = output<WjGridRowsReceive<T>>();

  /** The user can pin columns: the grid reads `pinning`. Off by default (declared sides only). */
  readonly pinColumns = input(false, { transform: booleanAttribute });

  /**
   * CSS classes for a row, from the row and its index in the displayed order. A pinned row gets
   * its index in its own section. They must not reuse the names the grid gives its rows: `row`,
   * `odd`, `row-group`, `pinned-row`, `context`, `moving`, `detached`.
   */
  readonly rowClass = input<(row: T, index: number) => WjGridClass>();

  /**
   * CSS classes for a cell, from its value, its row and its column; pinned rows' cells too.
   * `WjGridCellContext.column` and the `cellClass` column argument are the effective column;
   * identity with the declared column is not guaranteed. The classes must not reuse the names the
   * grid gives its cells: `cell`, `stuck`, `pin-edge`, `handle`, `selector`, `plain-text`, `wrap`,
   * `invalid`, `error-at-start`, `in-run`, `run-goes-on`, `in-group`, `in-tree`, `editing`.
   */
  readonly cellClass = input<(value: unknown, row: T, column: WjGridColumn<T>) => WjGridClass>();

  /**
   * The grid's accessible name. It lands on the element with `role="grid"`; an `aria-label` on
   * `<wj-grid>` does not name the grid.
   */
  readonly ariaLabel = input<string>();

  /** The id of the element that names the grid, as an alternative to `ariaLabel`. */
  readonly ariaLabelledby = input<string>();

  /**
   * Emits the grid's commands once, after the first render: keep the object to open
   * the column chooser from an app's own button.
   */
  readonly apiReady = output<WjGridApi<T>>();

  // ----- Dependencies and queries -----

  private readonly intl = inject(WjGridIntl);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly changeDetector = inject(ChangeDetectorRef);

  /** The open menu's element, to know whether it holds focus when it closes. */
  private readonly cellEditor = viewChild(WjGridCellEditor);
  private readonly optionSearch = viewChild(WjGridOptionSearch);
  private readonly menuElement = viewChild(WjGridMenu, { read: ElementRef });
  /** Where moved rows would go (#289). */
  private readonly rowLine = viewChild<ElementRef<HTMLElement>>('rowLine');
  /** The open filter dialog. */
  private readonly filterDialogElement = viewChild(WjGridFilterDialog);

  /** The app's own label of the group rows (#285, D5). @internal */
  protected readonly rowGroupLabelTemplate = contentChild<WjGridRowGroupLabel<T>>(
    WjGridRowGroupLabel,
    { descendants: false },
  );

  /** What the app shows under an open row (#287). @internal */
  protected readonly detailTemplate = contentChild<WjGridRowDetail<T>>(WjGridRowDetail, {
    descendants: false,
  });

  /** What the app shows in a full-width row (#288). @internal */
  protected readonly fullWidthTemplate = contentChild<WjGridFullWidthRow<T>>(WjGridFullWidthRow, {
    descendants: false,
  });

  /** The app's template of one card (#328, D4); without it the grid draws the columns. @internal */
  protected readonly cardTemplate = contentChild<WjGridCard<T>>(WjGridCard, {
    descendants: false,
  });

  /** One tooltip per grid: the full text of a truncated cell or header. */
  private readonly tooltip = viewChild.required<ElementRef<HTMLElement>>('tooltip');

  // ----- State -----

  private readonly scrollTop = signal(0);
  /** The host's `scrollLeft`, in px: negative towards the end in RTL (#267, D7). */
  private readonly scrollLeft = signal(0);
  private readonly viewportHeight = signal(0);
  private readonly rootFontSize = signal(16);
  /** The host's border-box width in px, from the resize observer; 0 until measured. */
  private readonly hostWidth = signal(0);
  /** The host's content-box width in px, which the columns share; 0 until measured. */
  private readonly contentWidth = signal(0);
  /** The header rows' border-box height in px, from the resize observer; 0 until measured. */
  private readonly headerBlockPx = signal(0);
  /**
   * The top rows' rowgroup border-box height in px, from `wjBlockHeight`; 0 until measured.
   *
   * @internal
   */
  protected readonly topRowsPx = signal(0);
  /** The bottom rows' rowgroup border-box height in px, as `topRowsPx`. @internal */
  protected readonly bottomRowsPx = signal(0);

  /**
   * The last pointer pressed on the grid was a finger. Set by every press, before the
   * next touch starts, as the browser reads `touch-action` when a touch begins.
   *
   * @internal
   */
  protected readonly touchPointer = signal(false);

  /** A pen was: a drag of it scrolls, as a finger's does. */
  private readonly penPointer = signal(false);

  /** Per-grid id prefix for the descriptions of sortable and resizable headers. @internal */
  protected readonly gridId = `wj-grid-${nextGridId++}`;

  // ----- Models: the columns and rows as shown -----

  /**
   * The height of a row of the density, in rem; the header row's too, at least (#268).
   *
   * @internal
   */
  protected readonly baseRowHeight = computed(() => ROW_HEIGHT[this.density()]);

  /** The models of the view as one state (#266): read, restored, and `stateChange` after user writes. */
  private readonly gridState = new GridState(
    {
      sort: this.sort,
      filters: this.filters,
      combinedFilter: this.combinedFilter,
      quickFilter: this.quickFilter,
      widths: this.widths,
      order: this.order,
      visibility: this.visibility,
      pinning: this.pinning,
      openColumnGroups: this.openColumnGroups,
      groupBy: this.groupBy,
      openRowGroups: this.openRowGroups,
      calculatedColumns: this.calculatedColumns,
      pivot: this.pivot,
    },
    (state) => this.stateChange.emit(state),
    () => this.destroyed,
  );

  /**
   * Whether rows have handles (#289): from the inputs alone, as the columns depend on it.
   *
   * @internal
   */
  protected readonly offersMoving = computed(
    () =>
      (this.moveRows() !== false || this.rowExchange() !== undefined) &&
      this.rowId() !== undefined &&
      !this.hasLostParents(),
  );

  /** Rows of a server that name a parent and are in no tree (#286): a move would lose it. */
  private readonly hasLostParents = computed(
    () => this.parentId() !== undefined && this.remotePort()?.isTree === false,
  );

  /** The rows of the app at both edges, which no calculated column reads (#886, D2). */
  private readonly rowsOfEdges = computed(
    () => new Set<unknown>([...unwrap(this.pinnedTopRows()), ...unwrap(this.pinnedBottomRows())]),
  );
  /** Apart from them: it stays the same when they change, and with it what a sort depends on. */
  private readonly hasRowsOfEdges = computed(() => this.rowsOfEdges().size > 0);
  private readonly dataRows = computed(() => new Set<unknown>(this.rowModel.source()));
  private readonly calculatedList = computed(
    () => sanitizeCalculatedColumns(this.calculatedColumns()) ?? [],
  );
  /** The columns of the app, with the results of `wj-grid-formulas` (#887). @internal */
  protected readonly formulas: FormulaPlaces = new FormulaPlaces(this.destroyRef, {
    // Their rows are `unknown`: a component next to the grid does not know its row type.
    appColumns: this.columns as Signal<readonly unknown[]> as Signal<
      readonly WjGridColumn<unknown>[]
    >,
    calculated: this.calculatedList,
    rows: computed(() => this.rowModel.source()),
    rowId: computed(
      () => (this.rowId() as ((row: unknown) => string | number) | undefined) ?? null,
    ),
    isRemote: computed(() => this.remotePort() !== null),
    intl: this.intl,
  });
  /** The columns of `wj-grid-calculated-columns` (#886). */
  private readonly calculated: CalculatedPlaces = new CalculatedPlaces(this.destroyRef, {
    appColumns: this.formulas.columns,
    list: this.calculatedList,
    isRemote: computed(() => this.remotePort() !== null),
    // The app may pin one of the data rows, which has its values in both places. They come first:
    // a value of theirs must not depend on the pinned rows, or a change of these sorts them again.
    isPinnedRow: (row) =>
      this.hasRowsOfEdges() && !this.dataRows().has(row) && this.rowsOfEdges().has(row),
    intl: this.intl,
    write: (list) => {
      this.calculatedColumns.set(list);
      this.gridState.written();
    },
    act: (run) => this.openDialog(() => this.actFromOutside(run)),
    firstRow: () => this.find.firstRowInView(),
    shown: computed(() => this.columnModel.resolved().map(({ id }) => id)),
    alwaysShown: computed(() => this.columnLists.alwaysShown()),
    focusHeader: (columnId) => this.focusHeaderOf(columnId),
    focusCell: () => this.focus.focusActiveCell(),
    announcer: { announceLater: (text) => this.announcer.announceLater(text) },
  });
  /** The columns of the app, and those that people calculate after them. */
  private readonly dataColumns = computed<readonly WjGridColumn<T>[]>(() => {
    const appColumns = this.formulas.columns() as readonly WjGridColumn<T>[];
    const calculated = this.calculated.columns() as readonly WjGridColumn<T>[];
    return calculated.length > 0 ? [...appColumns, ...calculated] : appColumns;
  });

  /** The columns as every part of the grid reads them (#275, D6); most warnings read the input. */
  private readonly gridColumns = computed<readonly WjGridColumn<T>[]>(() =>
    withControlColumns(this.dataColumns(), {
      canSelect: this.rowSelection() !== undefined,
      canMove: this.offersMoving(),
    }),
  );

  /** The grid's live region: sorts, resizes, moves and a paginator's actions. @internal */
  protected readonly announcer = new GridAnnouncer();

  /** The pivot of `wj-grid-pivot` (#888). */
  private readonly pivoting: PivotPlaces<T> = new PivotPlaces<T>(
    this.destroyRef,
    {
      pivot: computed(() => sanitizePivot(this.pivot())),
      groupBy: this.groupBy.asReadonly(),
      sort: this.sort.asReadonly(),
      isRefused: computed(
        () => this.remotePort()?.canPivot === false || this.rowModel.treeRows.isOn(),
      ),
      isRemote: computed(() => this.remotePort() !== null),
      sent: computed(() => this.remotePort()?.pivot() ?? null),
      columns: computed(() => this.rowModel.rowGroups.resolved()),
      rowFields: computed(() => this.rowModel.rowGroups.columns()),
      rows: computed(() => this.rowModel.viewRows()),
      levelOf: (column) => this.rowModel.rowGroups.levelByValue(column),
      labelOf: (group) => this.rowModel.rowGroups.texts.labelOf(group),
      intl: this.intl,
      write: ({ groupBy = this.groupBy(), pivot = this.pivot() }) => {
        this.groupBy.set(groupBy);
        this.pivot.set(pivot);
        this.viewChangedByUser();
      },
      announcer: {
        announce: (text) => this.announcer.announce(text),
        announceLater: (text) => this.answerAnnouncer.announceLater(text),
        speakThrough: (channel) => this.announcer.speakThrough(channel),
      },
    },
    computed(() => !!this.remotePort()?.answered()),
  );
  private readonly isPivoted = computed(() => this.pivoting.shown() !== null);
  /** What people do to the rows and columns of the app: not to those of a pivot (#888, D15). */
  private readonly canReorder = this.unlessPivoted(this.reorderColumns);
  private readonly canPin = this.unlessPivoted(this.pinColumns);
  private readonly canUndo = this.unlessPivoted(this.undo);
  /** The columns shown, and what the readers of the app's rows need of its own columns (#888). */
  private readonly columnLists: GridColumns<T> = new GridColumns<T>({
    columns: this.gridColumns,
    columnGroups: this.columnGroups,
    pivot: this.pivoting.shown,
    isRemote: this.pivoting.port.isRemote,
    visibility: this.visibility,
    order: this.order,
    pinning: this.pinning,
    pinColumns: this.pinColumns,
    resolved: computed(() => this.rowModel.rowGroups.resolved()),
    shown: { allResolved: computed(() => this.columnModel.allResolved()) },
  });

  /**
   * The writer of `order`, `visibility`, `pinning`, `widths` and `openColumnGroups` for user
   * actions; `gridState` writes them only to restore a state.
   *
   * @internal
   */
  protected readonly columnModel: ColumnModel<T> = new ColumnModel<T>(
    {
      columns: this.columnLists.shown,
      columnGroups: this.columnLists.shownGroups,
      reorderColumns: this.canReorder,
      pinColumns: this.canPin,
      hostWidth: this.hostWidth,
      contentWidth: this.contentWidth,
      rootFontSize: this.rootFontSize,
      intl: this.intl,
      rowNumberWidth: computed(() => this.rowNumbers.width()),
    },
    {
      order: this.order,
      visibility: this.visibility,
      pinning: this.pinning,
      widths: this.widths,
      openColumnGroups: this.openColumnGroups,
      written: () => this.gridState.written(),
    },
  );

  /** The grid's width in rem; a hidden grid keeps the last one, so it never changes layout. */
  private readonly layoutWidthRem = linkedSignal<number, number>({
    source: () => this.columnModel.widthRem(),
    computation: (width, previous) =>
      Number.isFinite(width) ? width : (previous?.value ?? Infinity),
  });

  /** `cardBelow` when it is a width, else undefined: always a table. */
  private readonly cardBelowRem = computed(() => {
    const cardBelow = this.cardBelow();
    return usableWidth(cardBelow) ? cardBelow : undefined;
  });

  /**
   * The number of rows that pass the filters, on every page: `rows` without the pinned ones. For
   * an app that says what its `rowFilter` left; the grid announces what its own filters leave. 0
   * before the grid is first drawn, so a template may read it above the grid.
   */
  readonly filteredRowCount: Signal<number> = computed(() =>
    this.hasInputs() ? this.rowModel.rowCount() : 0,
  );

  /** Whether the grid shows a table or cards now: cards below `cardBelow`. */
  readonly layout: Signal<WjGridLayout> = computed(() =>
    layoutFor(this.layoutWidthRem(), this.cardBelowRem()),
  );

  /**
   * The base height of a row in this layout, in rem: the density's, or a card's least one.
   *
   * @internal
   */
  protected readonly rowBase = computed(() =>
    this.layout() === 'cards'
      ? Math.max(CARD_MIN_HEIGHT, this.baseRowHeight())
      : this.baseRowHeight(),
  );

  /** The table column of a card's focus until the user moves: the one that titles the card. */
  private readonly homeColumn = computed<HomeColumn | null>(
    () => {
      const columnId = this.columnModel.alwaysShown();
      const column = this.columnModel.resolved().findIndex(({ id }) => id === columnId);
      return columnId === undefined || column < 0 ? null : { column, columnId };
    },
    { equal: (a, b) => a?.column === b?.column && a?.columnId === b?.columnId },
  );

  /** The server the rows come from, `null` when the app gives all of them (#283). */
  private readonly remotePort = computed(() => {
    const remote = this.remote();
    return remote ? (remotePortOf(remote) ?? null) : null;
  });

  /** Announces rows left by a filter, once a server has said how many (#283). */
  private readonly answerAnnouncer: Pick<GridAnnouncer, 'announceLater'> = {
    announceLater: (text) => this.remoteLink.whenAnswered(() => this.announcer.announceLater(text)),
  };

  /**
   * The port a paginator binds to (#269), and its range of the view rows. Built above `rowModel`,
   * which reads the range.
   */
  private readonly pager: GridPager = new GridPager({
    host: this.host,
    growWithRows: this.growWithRows,
    rowCount: () => this.rowModel.shownCount(),
    hasGroupPages: () => this.rowModel.hasServerGroups(),
    intl: this.intl,
    announcer: this.announcer,
    gridElementId: this.gridId,
    isRemote: () => this.remotePort() !== null,
    listedRows: () => this.remoteLink.listedRows(),
    isUnanswered: () => this.remoteLink.isUnanswered(),
    askAgain: () => this.remotePort()?.retry(),
    whenAnswered: (act) => this.remoteLink.whenSourceAnswers(act),
  });

  /**
   * The rows as shown: sorted, keyed and cut to a paginator's range. Reads `sort`, never writes it.
   *
   * @internal
   */
  protected readonly rowModel: RowModel<T> = new RowModel<T>(
    {
      rows: this.rows,
      pinnedTopRows: this.pinnedTopRows,
      pinnedBottomRows: this.pinnedBottomRows,
      rowKey: (row) => this.rowKey(row),
      sort: this.sort,
      filters: this.filters,
      combinedFilter: this.combinedFilter,
      quickFilter: this.quickFilter,
      searchedColumns: this.columnLists.searched,
      rowFilter: this.rowFilter,
      columns: this.gridColumns,
      groupBy: this.groupBy,
      openRowGroups: this.openRowGroups,
      rowGroupsOpenByDefault: this.rowGroupsOpenByDefault,
      rowGroupFooters: this.rowGroupFooters,
      parentId: computed(() => (this.rowId() ? this.parentId() : undefined)),
      lazyChildren: this.lazyChildren,
      openRows: this.openRows,
      rowsOpenByDefault: this.rowsOpenByDefault,
      sortableIds: this.columnModel.sortableIds,
      intl: this.intl,
      range: this.pager.range,
      remote: this.remotePort,
      pivot: this.pivoting.shown,
    },
    this.gridId,
  );

  /** The numbers of the rows (#883). @internal */
  protected readonly rowNumbers = new RowNumbers<T>({
    rowModel: this.rowModel,
    rowKey: (row) => this.rowKey(row),
    sheet: this.formulas,
    intl: this.intl,
  });

  /** The rows that are one cell as wide as the grid (#288). @internal */
  protected readonly fullWidthRows = new FullWidthRows<T>({
    isFullWidthRow: this.isFullWidthRow,
    hasTemplate: computed(() => this.fullWidthTemplate() !== undefined),
    isTree: this.rowModel.treeRows.isOn,
    source: this.rowModel.source,
    rowKey: (row) => this.rowKey(row),
  });

  /** The rows that show more under them, and which are open (#287). @internal */
  protected readonly rowDetails = new RowDetails<T>({
    isOn: computed(
      () =>
        this.detailTemplate() !== undefined &&
        this.rowId() !== undefined &&
        !this.rowModel.treeRows.isOn(),
    ),
    items: this.rowModel.items,
    keys: this.rowModel.keys,
    openRowDetails: this.openRowDetails,
    hasRowDetail: computed(() => {
      const hasDetail = this.hasRowDetail();
      return (row: T) => !this.fullWidthRows.isFullWidth(row) && (hasDetail?.(row) ?? true);
    }),
    rowKey: (row) => this.rowKey(row),
  });

  /** The height of the box that scrolls, in rem. */
  private readonly viewportRem = computed(() => this.viewportHeight() / this.rootFontSize());

  /** The scroll position in the data rows, whether the top block sticks or not (#605). */
  private readonly dataScroll = new DataScroll({
    host: this.host,
    injector: this.injector,
    scrollTop: this.scrollTop,
    bodyStart: (): number => this.view.bodyStart() * this.rootFontSize(),
    scrolled: () => this.onScroll(),
  });

  /** Where each row sits, and the rows in view (#268). @internal */
  protected readonly rowLayout = new RowLayout<T>({
    openDetails: this.rowDetails.openKeys,
    items: this.rowModel.items,
    keys: this.rowModel.keys,
    pinnedItems: this.rowModel.pinnedItems,
    // Columns hidden by `hideBelow` are not resolved: their text never sizes a row.
    contentSized: computed(() => this.columnModel.resolved().some((column) => column.source.wrap)),
    layout: this.layout,
    baseRowHeight: this.baseRowHeight,
    rowBase: this.rowBase,
    isPivoted: this.isPivoted,
    cardGuess: computed(
      () => CARD_GUESS.padding + CARD_GUESS.column * this.columnModel.cardColumns().length,
    ),
    rowMinHeight: this.rowMinHeight,
    scrollTop: computed(() => this.dataScroll.top() / this.rootFontSize()),
    viewportHeight: this.viewportRem,
    growWithRows: this.growWithRows,
  });

  // ----- Derived state -----

  /** The column a column resize is drafting, for its header's `.resizing` class. @internal */
  protected readonly resizingColumn = computed(() => {
    const target = this.columnModel.draft()?.target;
    return target?.kind === 'column' ? target.columnId : null;
  });

  /** The key of the group fragment being resized, for its outline; else null (#448). @internal */
  protected readonly resizingGroup = computed(() => {
    const target = this.columnModel.draft()?.target;
    return target?.kind === 'group' ? target.key : null;
  });

  /** The filter row is drawn: in a table with a shown column that filters (#273, D12). @internal */
  protected readonly hasFilterRow = computed(
    () =>
      this.showFilterRow() &&
      this.layout() === 'table' &&
      this.columnModel.resolved().some((column) => column.source.filterable),
  );

  /** The user can mark cells: in a table, not in cards (#276, D1). @internal */
  protected readonly marksCells = computed(() => this.cellSelection() && this.layout() === 'table');

  /**
   * Whether a cell of the grid can be reached with Tab: not while the app's rows load or failed.
   * With rows of a server the headers can, as another sort or filter is a way out (#283, D5).
   *
   * @internal
   */
  protected readonly hasTabStop = computed(() => this.canHaveTabStop() && this.isInTabOrder());

  /** @internal */
  protected readonly canHaveTabStop = computed(() => {
    const isWithoutRows = this.state() === 'loading' || this.state() === 'error';
    return !isWithoutRows || (this.remotePort() !== null && !this.loading() && !this.error());
  });

  /** The detail of another grid's row around this one, if there is any (#287, D8). */
  private readonly enclosingDetail = inject(ENCLOSING_DETAIL, { optional: true });
  /** Whether the grid is a control of that detail itself; `null` until the first render tells. */
  private readonly isControlOfDetail = signal<boolean | null>(null);
  /** In a detail the grid has a Tab stop while the user is in it, as the other controls. */
  private readonly isInTabOrder = computed(() => {
    const detail = this.enclosingDetail;
    return detail === null || this.isControlOfDetail() === false || this.isEnteredWith(detail);
  });

  /** What the body shows: the rows, or the slot of the state that replaces them. @internal */
  protected readonly state = computed<BodyState>(() => {
    if (this.error() || this.remoteLink.failure() === 'view') {
      return 'error';
    }
    if (this.rowModel.hasRows()) {
      return 'rows';
    }
    return this.loading() || this.remoteLink.isFirstLoad() ? 'loading' : 'empty';
  });

  /**
   * The header rows, and the rows of every section when there are any (#270); without any, cards
   * have one row for the state cell.
   *
   * @internal
   */
  protected readonly ariaRowCount = computed(() => {
    if (this.state() === 'rows') {
      const rows = lastRow(this.rowModel.counts()) + this.remoteLink.rowsNotHere();
      // ARIA's own way to say that the count is not known.
      const all = this.rowsAboveBody() + rows + this.rowDetails.count();
      return this.remoteLink.isOpenEnded() ? -1 : all;
    }
    return this.layout() === 'cards' ? 1 : this.rowsAboveBody();
  });

  /**
   * The columns of a card without a template: the one that titles it, then the others.
   *
   * @internal
   */
  protected readonly defaultCard = computed(() => {
    const columns = this.columnModel.cardColumns();
    const titleId = this.columnModel.alwaysShown();
    return {
      title: columns.find((column) => column.id === titleId),
      facts: columns.filter((column) => column.id !== titleId),
    };
  });

  /** The card columns as the app declared them, for its template. @internal */
  protected readonly cardSources = computed(() =>
    this.columnModel.cardColumns().map((column) => column.source),
  );

  /**
   * The height of the data rows, in rem. Null, so the rows give it themselves, when all of them
   * are drawn at the height of their content: an estimate would limit the scroll of the page on a
   * switch to cards (#328, D12).
   *
   * @internal
   */
  protected readonly bodyHeight = computed(() => {
    const isMeasured = this.rowLayout.mode() === 'content' || this.rowLayout.hasDetails();
    return this.growWithRows() && isMeasured ? null : this.rowLayout.total();
  });

  /** Every view row's key, so a key repeated on two pages is reported in dev mode (#269, D3). */
  private readonly everyPageKeys = computed(() => ({
    ...this.rowModel.sectionKeys(),
    data: this.rowModel.viewKeys(),
  }));

  /** How far the stuck columns reach from each side, in rem; cards have no columns. @internal */
  protected readonly stuckSides = computed<{ start: number | null; end: number | null }>(() =>
    this.layout() === 'cards' ? { start: null, end: null } : this.columnModel.pinLayout(),
  );

  /** The texts in use, for the template and the column chooser. @internal */
  protected readonly texts = this.intl.texts;

  /** The language in use, for the template. @internal */
  protected readonly locale = this.intl.locale;

  /**
   * The name of the cell that stands in for the cards while there are none (#328, D8).
   *
   * @internal
   */
  protected readonly stateLabel = computed(() => {
    const texts = this.texts();
    switch (this.state()) {
      case 'error':
        return texts.rowsFailed;
      case 'loading':
        return texts.rowsLoading;
      default:
        return this.rowModel.areAllFilteredOut() ? texts.noMatchingRows : texts.noRows;
    }
  });

  // ----- Plain fields: not signals, as they never change or nothing renders from them -----

  /** The view as data, for `getTable` (#290). */
  private readonly viewTable = new ViewTable<T>({
    intl: this.intl,
    columnModel: this.columnModel,
    appColumns: this.columnLists,
    isPivoted: this.isPivoted,
    rowModel: this.rowModel,
    hasMoreRows: () => this.rowModel.hasMoreRows(),
    hasLabels: computed(() => this.labelColumn() >= 0),
    hasCells: (row) => this.fullWidthRows.hasCells(row),
    rowKey: (row) => this.rowKey(row),
    isSelected: (key) => this.selection.isSelected(key) === true,
    noteOf: (column, row) => this.notes.noteOf(column, row, 'data'),
    labelOf: (item) => this.itemLabel(item),
    isRtl: () => this.isRtl(),
  });
  /** What `apiReady` emits; calls after destroy do nothing. */
  private readonly api: WjGridApi<T> = {
    openColumnChooser: () => {
      this.openDialog(() => this.chooser.openChooser({ element: this.focusedElement() }));
    },
    openColumnFilter: (columnId) => {
      const opener = { element: this.focusedElement() };
      this.openDialog(() => this.filterDialog.openFor(columnId, opener));
    },
    selectAll: () => {
      if (!this.destroyed) {
        this.selection.selectAll();
      }
    },
    openAllRowGroups: () => this.setAllRowGroupsOpen(true),
    closeAllRowGroups: () => this.setAllRowGroupsOpen(false),
    openAllRows: () => this.setAllRowsOpen(true),
    closeAllRows: () => this.setAllRowsOpen(false),
    undo: () => {
      if (this.canStep()) {
        this.history.undo();
      }
    },
    redo: () => {
      if (this.canStep()) {
        this.history.redo();
      }
    },
    canUndo: computed(() => this.history.canUndo()),
    canRedo: computed(() => this.history.canRedo()),
    clearHistory: () => this.history.clear(),
    getState: () => this.gridState.read(),
    setState: (state) => {
      if (!this.destroyed) {
        // A resize, a move or a drag in progress is cancelled, writing nothing (D7).
        this.gestures.endGesture('cancel');
        this.gridState.restore(state);
      }
    },
    getTable: (options = {}) =>
      this.destroyed
        ? { locale: this.intl.locale(), isRtl: false, columns: [], rows: [] }
        : this.viewTable.read(options),
  };

  private destroyed = false;

  /** Whether the required inputs can be read: a template above the grid runs before they are set. */
  private readonly hasInputs = signal(false);

  // ----- Owners, built in dependency order (ADR-0007): each takes its port -----

  private readonly gate = new ClickGate();
  /** Empty until the constructor registers the three owners built below. */
  private readonly gestures = new GestureList(this.injector);
  /** Bound in the constructor: the header menu and the view are built after their readers. */
  private readonly menuStatus = new LateBound<MenuStatus>('MenuStatus');
  private readonly viewMetrics = new LateBound<ViewMetrics>('ViewMetrics');
  /** What a header's tooltip says (#451): the view is built after the tooltip. */
  private readonly headerTexts = new LateBound<Pick<GridView<T>, 'tooltipTextOf'>>('HeaderTexts');
  /** The component's DOM accessors, as the ports name them. */
  private readonly dom = {
    host: this.host,
    isRtl: () => this.isRtl(),
    ownCell: (target: EventTarget | null) => this.ownCell(target),
    ownFocusTarget: (target: EventTarget | null) => this.ownFocusTarget(target),
    cellAt: (row: number, column: number) => this.cellAt(row, column),
    spanAt: (row: number, column: number): ColumnSpan => this.columnSpans.at(row, column),
    detailCellAt: (row: number) => this.ownElement(`[data-wj-grid-detail][data-row="${row}"]`),
    stateCell: () => this.stateCell(),
    groupCellAt: (groupId: string, originColumnId: string) =>
      this.groupCellAt(groupId, originColumnId),
    headerCellOf: (columnId: string) => this.headerCellOf(columnId),
    filterCellOf: (columnId: string) =>
      this.ownElement(`[data-wj-grid-filter="${CSS.escape(columnId)}"]`),
    valueElement: (row: number, columnId: string) => this.valueElement(row, columnId),
    activeAt: (position: GridPosition) => this.activeAt(position),
  };
  private readonly menuClose = { close: () => this.menuStatus.get().close() };

  /** @internal */
  protected readonly cellTooltip = new CellTooltip<T>({
    ...this.dom,
    tooltip: this.tooltip,
    columnModel: this.columnModel,
    gestures: this.gestures,
    menuStatus: { isOpen: () => this.menuStatus.get().isOpen() },
    headerText: (cell) => this.headerTexts.get().tooltipTextOf(cell),
  });
  /** @internal */
  protected readonly focus = new GridFocus<T>({
    staysOpen: (): boolean => this.editing.staysOpen(),
    ...this.dom,
    injector: this.injector,
    state: this.state,
    layout: this.layout,
    homeColumn: this.homeColumn,
    filterRow: this.hasFilterRow,
    rowKeys: this.rowModel.sectionKeys,
    openDetails: this.rowDetails.openKeys,
    hasOpenDetail: (row) => {
      const place = placeOf(row, this.rowModel.counts());
      return place.section === 'data' && this.rowDetails.isOpenAt(place.index);
    },
    scrollDetail: (cell, direction): boolean => this.detailScroll.scrollOn(cell, direction),
    columnModel: this.columnModel,
    gestures: this.gestures,
    cellTooltip: this.cellTooltip,
    pageTarget: (row, direction) => this.viewMetrics.get().pageTarget(row, direction),
    inStuckRow: (row) => this.viewMetrics.get().inStuckRow(row),
    isLastInputKey: () => this.isLastInputKey(),
  });
  /** Asks a server for the contents in view (#785). */
  private readonly contentQueue: ContentQueue = new ContentQueue({
    port: computed(() => this.remoteLink.connected()),
    toRead: () => this.rowModel.contents().toRead(),
    isInReach: (first, last) => this.isInReach(first, last),
    isAsTallAsRows: () => this.growWithRows() || this.isAsTallAsRows(),
  });
  /** Less than one height of the grid is left below what is in view (#283, D6). */
  private readonly isNearEnd = computed(() => {
    const height = this.viewportRem();
    const bottom = this.dataScroll.top() / this.rootFontSize() + height;
    // A hidden grid has no height, and no end the user could near.
    return height > 0 && this.rowLayout.total() - bottom < height;
  });
  private isKeyLast = false;
  /** Whether the last input in the grid was a key, not a press. @internal */
  protected readonly isLastInputKey = (): boolean => this.isKeyLast;
  /** Asks a server for the rows the grid shows (#283). @internal */
  protected readonly remoteLink: RemoteLink<T> = new RemoteLink<T>({
    remote: this.remote,
    port: this.remotePort,
    pager: this.pager,
    rowModel: this.rowModel,
    pivot: computed(() => this.pivoting.wanted()?.question() ?? null),
    isPivotLost: this.pivoting.isLost,
    groupBy: this.groupBy,
    parentId: this.parentId,
    lazyChildren: this.lazyChildren,
    isTree: this.rowModel.treeRows.isOn,
    rowFilter: this.rowFilter,
    isReadingContent: this.contentQueue.isBusy,
    owner: {
      rowKey: (row) => this.rowKey(row as T),
      parentOf: (row) => this.parentId()?.(row as T),
      pathOf: (row, columnIds) => this.rowModel.rowGroups.server.pathOf(row as T, columnIds),
      rowsCame: (keys) => untracked(() => this.selectUnderSelected(keys)),
      contentRead: (key) => {
        this.contentQueue.resume();
        this.contentLoads.onRead(key);
      },
      contentFailed: (key, reason) => {
        this.contentQueue.pause();
        this.contentLoads.onFailed(key, reason);
      },
    },
    growWithRows: this.growWithRows,
    isNearEnd: this.isNearEnd,
    isLastInputKey: this.isLastInputKey,
    scrollToStart: () => {
      this.pager.scrollToStart();
      // At once: the event of the scroll comes after what depends on the position.
      this.onScroll();
    },
    isAsTallAsRows: () => this.isAsTallAsRows(),
    focus: this.focus,
    announcer: this.announcer,
    texts: this.texts,
  });
  private readonly sorting = new GridSorting<T>(this.sort, {
    intl: this.intl,
    announcer: this.announcer,
    columnModel: this.columnModel,
    sortKeys: this.rowModel.sortKeys,
    sortState: this.rowModel.sortState,
    maxSortKeys: this.rowModel.maxSortKeys,
    focus: this.focus,
    written: () => this.viewChangedByUser(),
  });
  /**
   * The user's filters: the filter items of the menu, the dialog's writes, the words (#273).
   *
   * @internal
   */
  protected readonly filtering = new GridFiltering<T>(this.filters, {
    intl: this.intl,
    announcer: this.answerAnnouncer,
    columns: this.gridColumns,
    effectiveFilters: this.rowModel.effectiveFilters,
    isCombinedFiltered: () => this.rowModel.effectiveCombinedFilter() !== null,
    rowCount: this.rowModel.rowCount,
    totalCount: this.rowModel.totalCount,
    written: () => this.viewChangedByUser(),
    openDialog: (columnId) => this.filterDialog.openFor(columnId, { columnId }),
  });
  /** The quick filter written by the user, for `wj-grid-quick-filter` (#274). */
  private readonly quickFiltering = new QuickFiltering(this.quickFilter, {
    intl: this.intl,
    announcer: this.answerAnnouncer,
    text: this.rowModel.quickText,
    words: this.rowModel.quickWords,
    rowCount: this.rowModel.rowCount,
    totalCount: this.rowModel.totalCount,
    stateWritten: () => this.gridState.written(),
    rowsChanged: () => this.pager.viewChanged(),
  });
  /** The filter across columns written by the user, for `wj-grid-combined-filter` (#787). */
  private readonly combinedFiltering = new CombinedFiltering(this.combinedFilter, {
    intl: this.intl,
    announcer: this.answerAnnouncer,
    columns: computed(() => this.columnLists.listed().map(combinedFilterColumn)),
    filter: this.rowModel.wellFormedCombinedFilter,
    effective: this.rowModel.effectiveCombinedFilter,
    fold: this.rowModel.textFold,
    rowCount: this.rowModel.rowCount,
    totalCount: this.rowModel.totalCount,
    act: (run) => this.actFromOutside(run),
    stateWritten: () => this.gridState.written(),
    rowsChanged: () => this.pager.viewChanged(),
  });
  /** The tree whose rows select those under them (#286, D9). */
  private readonly selectableTree = computed(() => {
    const { treeRows } = this.rowModel;
    const isOn = treeRows.isOn() && this.treeSelection() === 'descendants';
    return isOn && this.rowSelection() === 'multiple' ? treeRows : null;
  });
  /** The rows the user selects (#275). @internal */
  protected readonly selection = new RowSelection(this.selectedKeys, {
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    mode: this.rowSelection,
    selectOnClick: computed(() => this.selectOnClick() && !this.marksCells()),
    hasRows: computed(() => this.state() === 'rows'),
    isSelector: (column) => this.columnModel.resolved()[column]?.source.rowSelector === true,
    counts: this.rowModel.counts,
    keys: this.rowModel.keys,
    viewKeys: this.rowModel.viewKeys,
    allKeys: this.rowModel.allKeys,
    selectableKeys: computed(() => {
      const all = this.selectAllRows() === 'all' ? this.rowModel.allKeys() : null;
      return this.fullWidthRows.withoutThem(all === null ? this.rowModel.viewKeys() : [...all]);
    }),
    selectsNothing: (key) => {
      const { rowGroups, treeRows } = this.rowModel;
      return (
        rowGroups.isEnd(key) ||
        rowGroups.groupWith(key) !== null ||
        treeRows.isContext(key) ||
        treeRows.server.parentOfGap(key) !== undefined ||
        this.fullWidthRows.hasKey(key)
      );
    },
    tree: this.selectableTree,
    groupOf: (key) => this.selectableGroup(key),
  });
  /** The cells the user marks (#276). @internal */
  protected readonly marking = new CellSelection<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    cellTooltip: this.cellTooltip,
    columnModel: this.columnModel,
    isOn: this.marksCells,
    hasRows: computed(() => this.state() === 'rows'),
    rowSelection: this.rowSelection,
    counts: this.rowModel.counts,
    items: this.rowModel.items,
    rowsWithCells: (items) => this.fullWidthRows.rowsWithCells(items),
    keys: this.rowModel.keys,
    pageTarget: (row, direction) => this.viewMetrics.get().pageTarget(row, direction),
    rangeNote: () => this.status.sumText(),
  });
  /** Whole rows, marked from their numbers (#883). */
  private readonly rowMarks = new RowMarks<T>({
    columnModel: this.columnModel,
    counts: this.rowModel.counts,
    focus: this.focus,
    isOn: this.marksCells,
    selection: this.marking,
  });
  /** What `wj-grid-status-bar` shows (#292). */
  private readonly status: GridStatus<T> = new GridStatus<T>({
    intl: this.intl,
    rowModel: this.rowModel,
    isKnown: computed(() => this.state() === 'rows' || this.state() === 'empty'),
    isCountUnknown: this.remoteLink.isCountUnknown,
    selectedRows: this.selection.status,
    markedRange: this.marking.range,
    resolved: this.columnModel.resolved,
    coveredIn: (row) => this.columnSpans.coveredIn(row),
  });
  /** @internal */
  protected readonly filterDialog = new FilterDialogState<T>({
    ...this.dom,
    layout: this.layout,
    columns: this.gridColumns,
    columnModel: this.columnModel,
    effectiveFilters: this.rowModel.effectiveFilters,
    gestures: this.gestures,
    cellTooltip: this.cellTooltip,
    focus: this.focus,
    menuStatus: this.menuClose,
    filterValuesFrom: (columnId) => this.rowModel.filterValuesFrom(columnId),
    canAskBoth: this.rowModel.canAskBoth,
    distinctValues: (columnId) => this.rowModel.distinctValues(columnId),
  });
  /** What `wj-grid-sort-control` reads and calls: cards have no header to sort from (#606). */
  /**
   * The shown column with the labels of group rows, or the toggles of rows; -1 without any.
   *
   * @internal
   */
  protected readonly labelColumn = computed(() =>
    this.rowModel.hasLevels() || this.rowDetails.isOn() || this.pivoting.shown()
      ? this.columnModel.resolved().findIndex((column) => !isControlColumn(column.source))
      : -1,
  );
  /** The first shown column with data: names a row when no column does. */
  private readonly nameColumn = computed(() => {
    const isCards = this.layout() === 'cards';
    const shown = isCards ? this.columnModel.cardColumns() : this.columnModel.resolved();
    return shown.find((column) => !isControlColumn(column.source));
  });
  /** The width of a detail, in rem: what the columns share, once measured (#287, D6). @internal */
  protected readonly detailWidth = computed(() => {
    const width = this.columnModel.contentWidthRem();
    return Number.isFinite(width) ? width : null;
  });
  /**
   * The width of that column, or of a card, in rem: the indent takes half of it at most, less in a narrow one.
   *
   * @internal
   */
  protected readonly labelWidth = computed(() =>
    this.layout() === 'cards'
      ? this.columnModel.contentWidthRem()
      : (this.columnModel.solvedWidths()[this.labelColumn()] ?? 0),
  );
  /** Where that column starts now, in rem from the start of the row; 0 in cards. @internal */
  protected readonly labelStart = computed(() => this.startOfLabel());
  /** The contents that the user opens, from a server (#785). @internal */
  protected readonly contentLoads = new ContentLoads({
    intl: this.intl,
    announcer: this.announcer,
    errorHandler: inject(ErrorHandler),
    remote: this.remoteLink.connected,
    contentAt: (key) => this.rowModel.contents().contentAt(key),
    emptyTextOf: (key) => this.emptyTextOf(key),
    afterRender: (run) => afterNextRender(run, { injector: this.injector }),
  });
  /** The rows that stand for what a server has more of (#785, #885). */
  private readonly gapRows = new GapRows<T>({
    loads: this.contentLoads,
    focus: this.focus,
    counts: this.rowModel.counts,
    items: this.rowModel.items,
    keys: this.rowModel.keys,
    isRtl: () => this.isRtl(),
  });
  /** Rows in groups (#285). @internal */
  protected readonly rowGrouping = new RowGrouping<T>(
    { groupBy: this.groupBy, openRowGroups: this.openRowGroups },
    {
      intl: this.intl,
      announcer: this.announcer,
      focus: this.focus,
      gestures: this.gestures,
      layout: this.layout,
      groups: this.rowModel.rowGroups,
      loads: this.contentLoads,
      labelColumn: this.labelColumn,
      counts: this.rowModel.counts,
      items: this.rowModel.items,
      keys: this.rowModel.keys,
      canGroup: this.unlessPivoted(this.rowModel.canGroup),
      isRtl: () => this.isRtl(),
      written: () => this.gridState.written(),
      viewChanged: () => this.pager.viewChanged(),
    },
  );
  /** Rows in a tree (#286). @internal */
  protected readonly treeToggle = new TreeToggle<T>(
    {
      openRows: this.openRows,
      closedInFilter: this.rowModel.treeRows.closedInFilter,
      openedByUser: this.rowModel.treeRows.contents.openedByUser,
    },
    {
      intl: this.intl,
      announcer: this.announcer,
      focus: this.focus,
      gestures: this.gestures,
      layout: this.layout,
      rows: this.rowModel.treeRows,
      labelColumn: this.labelColumn,
      counts: this.rowModel.counts,
      keys: this.rowModel.keys,
      nameOf: (row) => this.rowLabel(row),
      isRtl: () => this.isRtl(),
      load: (node) => this.childLoads.start(node),
      contents: this.contentLoads,
    },
  );
  /** Rows that show more under them (#287). @internal */
  protected readonly rowDetailToggle = new RowDetailToggle<T>(this.openRowDetails, {
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    gestures: this.gestures,
    layout: this.layout,
    details: this.rowDetails,
    labelColumn: this.labelColumn,
    counts: this.rowModel.counts,
    rowAt: (index) => this.rowModel.rowAt(index),
    rowKey: (row) => this.rowKey(row),
    nameOf: (row) => this.rowLabel(row),
    reveal: (key) => this.detailScroll.revealOnceMeasured(key),
  });
  /** Rows the user moves (#289). */
  /** The rows as moves see them, in this grid or from another (#289). */
  private readonly movableRows = {
    items: this.rowModel.items,
    groups: {
      columns: this.rowModel.rowGroups.shownColumns,
      isOpen: (group: GroupRow<T>) => this.rowModel.rowGroups.isOpen(group),
      groupOfRow: (key: unknown) => this.rowModel.rowGroups.groupOfRow(key),
      labelOf: (group: GroupRow<T>) => this.rowModel.rowGroups.texts.labelOf(group),
    },
    rowKey: (row: T) => this.rowKey(row),
    mayWrite: (row: T, columnId: string) => this.mayWrite(row, columnId),
    keys: this.rowModel.keys,
    isSorted: computed(() => this.rowModel.sortKeys().length > 0),
    offsetOf: (index: number) => this.rowLayout.offsetOf(index),
    extentOf: (index: number) => this.rowLayout.extentOf(index),
  };
  /** @internal */
  protected readonly rowExchanging = new RowExchange<T>({
    ...this.movableRows,
    host: this.host,
    exchanges: inject(RowExchanges),
    exchange: computed(() => (this.isPivoted() ? undefined : this.rowExchange())),
    pointer: {
      nearestRow: (y) => this.pointerCells.nearestRow(y),
      scrollAtTopOrBottom: (y, elapsedMs) => this.pointerCells.scrollAtTopOrBottom(y, elapsedMs),
    },
    tree: this.rowModel.treeRows,
    heightOf: (index) => this.rowLayout.heightOf(index),
    emit: (rows) => this.rowsReceive.emit(rows),
  });
  /** @internal */
  protected readonly rowMoving = new RowMoving<T>({
    ...this.movableRows,
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    gestures: this.gestures,
    cellTooltip: this.cellTooltip,
    layout: this.layout,
    moveRows: this.moveRows,
    isOffered: this.offersMoving,
    tree: this.rowModel.treeRows,
    handleColumn: computed(() =>
      this.columnModel.resolved().findIndex((column) => column.source.rowHandle),
    ),
    counts: this.rowModel.counts,
    rowAt: (index) => this.rowModel.rowAt(index),
    isFullWidth: (row) => this.fullWidthRows.isFullWidth(row),
    isSelected: (key) =>
      this.rowSelection() !== undefined && this.selection.isSelected(key) === true,
    rowsBefore: () => this.pager.range()?.start ?? 0,
    rowTotal: () => this.knownRowCount(),
    nameOf: (row) => this.rowLabel(row),
    pageTarget: (row, direction) => this.viewMetrics.get().pageTarget(row, direction),
    cellAt: (row, column) => this.cellAt(row, column),
    openMenu: (cell) => this.cellMenuState.openAt(cell, null),
    exchange: this.rowExchanging,
    rows: this.rowModel.source,
    emit: (move) => this.rowsMove.emit(move),
  });
  /** @internal */
  protected readonly isControlColumn = isControlColumn;

  /**
   * Its cells hold one text the grid writes, and no element of the app or of a run (#293, D1).
   *
   * @internal
   */
  protected isPlainText({ cell, source }: WjGridResolvedColumn<T>): boolean {
    return !cell && !source.spanRows && !isControlColumn(source);
  }
  /** Rows of a tree that come when the user opens the one above (#286, D6). */
  private readonly childLoads = new ChildLoads<T>(this.rowModel.treeRows.loads, {
    intl: this.intl,
    announcer: this.announcer,
    errorHandler: inject(ErrorHandler),
    lazyChildren: this.lazyChildren,
    rows: this.rowModel.treeRows,
    nameOf: (row) => this.rowLabel(row),
    close: (key) => this.treeToggle.closeInModel(key),
    selectUnder: (key, added) => {
      if (this.selectableTree() !== null && this.selection.isSelected(key)) {
        this.selection.addSilently(added);
      }
    },
    afterRender: (run) => afterNextRender(run, { injector: this.injector }),
  });
  private readonly sortControl = new GridSortControl<T>({
    intl: this.intl,
    layout: this.layout,
    columnModel: this.columnModel,
    sortKeys: this.rowModel.sortKeys,
    sorting: this.sorting,
    groupColumns: computed(() =>
      this.rowModel.canGroup() && !this.isPivoted()
        ? this.gridColumns().filter((column) => column.groupable)
        : [],
    ),
    groupedBy: computed(() =>
      this.isPivoted() ? [] : this.rowModel.rowGroups.columns().map((column) => column.id),
    ),
    grouping: this.rowGrouping,
    focus: this.focus,
  });
  /**
   * Cards of a grid that sorts are described by the sort: no header shows it (#328, D7).
   *
   * @internal
   */
  protected readonly describesSort = computed(
    () => this.layout() === 'cards' && this.columnModel.anySortable(),
  );
  /** Cards are described by their filters too (#273, D4). @internal */
  protected readonly describesFilters = computed(
    () => this.layout() === 'cards' && this.filtering.words().size > 0,
  );
  /** `aria-describedby` of the grid, for cards. @internal */
  protected readonly describedBy = computed(() => {
    const ids = [
      this.describesSort() ? `${this.gridId}-sort-state` : null,
      this.describesFilters() ? `${this.gridId}-filter-state` : null,
    ].filter((id) => id !== null);
    return ids.length > 0 ? ids.join(' ') : null;
  });
  /** The sort in words, for the grid's description. @internal */
  protected readonly sortSentence = computed(() => this.sorting.sortSentence());
  /**
   * Opens and closes a collapsible column group (#264); the group toggle's click calls it.
   *
   * @internal
   */
  protected readonly collapsing = new GroupCollapsing<T>({
    intl: this.intl,
    announcer: this.announcer,
    columnGroups: this.columnLists.shownGroups,
    columnModel: this.columnModel,
    gestures: this.gestures,
    focus: this.focus,
  });
  /** @internal */
  protected readonly resizing = new ColumnResizing<T>({
    ...this.dom,
    injector: this.injector,
    intl: this.intl,
    announcer: this.announcer,
    columns: this.columnLists.shown,
    rootFontSize: this.rootFontSize,
    columnModel: this.columnModel,
    gestures: this.gestures,
    gate: this.gate,
    cellTooltip: this.cellTooltip,
    focus: this.focus,
    menuStatus: this.menuClose,
  });
  private readonly moving = new MoveMode<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    reorderColumns: this.canReorder,
    columnModel: this.columnModel,
    cellTooltip: this.cellTooltip,
    focus: this.focus,
  });
  /** @internal */
  protected readonly drag = new ColumnDrag<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    reorderColumns: this.canReorder,
    rootFontSize: this.rootFontSize,
    columnModel: this.columnModel,
    gestures: this.gestures,
    gate: this.gate,
    cellTooltip: this.cellTooltip,
    moving: this.moving,
    afterRender: (run) => afterNextRender(run, { injector: this.injector }),
  });
  /** A mouse can drag the headers: not in the modes, where a press does something else. @internal */
  protected readonly canDragColumns = computed(
    () =>
      this.canReorder() &&
      this.columnModel.movingIds().size === 0 &&
      !this.columnModel.draft()?.inMode,
  );
  private readonly pinningFeature = new ColumnPinning<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    pinColumns: this.canPin,
    columnModel: this.columnModel,
    focus: this.focus,
  });
  /** @internal */
  protected readonly chooser = new ColumnChooserState<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    columns: this.columnLists.shown,
    layout: this.layout,
    columnModel: this.columnModel,
    canMove: this.canReorder,
    filterWords: this.filtering.words,
    gestures: this.gestures,
    cellTooltip: this.cellTooltip,
    focus: this.focus,
    menuStatus: this.menuClose,
  });
  /** Runs an action of a component next to the grid. */
  private readonly actFromOutside = outsideAction({
    gestures: this.gestures,
    menuStatus: this.menuClose,
    cellTooltip: this.cellTooltip,
    isDestroyed: () => this.destroyed,
  });
  /** What `wj-grid-side-panel` shows and writes (#292). */
  private readonly panel = new GridPanel<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    columnModel: this.columnModel,
    listed: this.columnLists.listed,
    reorderColumns: this.canReorder,
    chooser: this.chooser,
    filtering: this.filtering,
    filterDialog: this.filterDialog,
    act: (run) => this.actFromOutside(run),
    isDestroyed: () => this.destroyed,
  });
  private readonly isDialogOpen = computed(
    () => this.chooser.chooserOpen() !== null || this.filterDialog.subject() !== null,
  );
  /**
   * The menu's contributors, in menu order: sort, filter, rows, width, pin, then Move, Hide and
   * Columns…, those for calculated columns, the app's.
   *
   * @internal
   */
  protected readonly menu = new HeaderMenuState<T>(
    {
      ...this.dom,
      intl: this.intl,
      menuElement: this.menuElement,
      columnModel: this.columnModel,
      gestures: this.gestures,
      cellTooltip: this.cellTooltip,
      focus: this.focus,
      dialogOpen: this.isDialogOpen,
      closeCellMenu: () => this.cellMenuState.close(),
    },
    [
      this.sorting,
      this.filtering,
      this.rowGrouping,
      this.resizing,
      this.pinningFeature,
      this.moving,
      this.chooser,
      // It has no row type: it reads the rows of any grid.
      this.calculated as unknown as MenuContributor<T>,
      new AppHeaderItems<T>(this.headerMenu),
    ],
  );
  /**
   * What a data row renders: the columns in and near the band, and the kept ones (#267).
   *
   * @internal
   */
  protected readonly columnWindow = new ColumnWindow<T>({
    resolved: this.columnModel.resolved,
    solvedWidths: this.columnModel.solvedWidths,
    pinLayout: this.columnModel.pinLayout,
    contentWidthRem: this.columnModel.contentWidthRem,
    scroll: computed(() => Math.abs(this.scrollLeft()) / this.rootFontSize()),
    active: this.focus.active,
    fitSubject: computed(() => [...this.resizing.fitSubjectIds(), ...this.menu.menuColumnIds()]),
    labelColumn: computed(() => this.columnModel.resolved()[this.labelColumn()]?.id ?? null),
    liftedIds: this.drag.liftedIds,
  });
  /** The cells that cover the columns after them (#288). @internal */
  protected readonly columnSpans: ColumnSpans<T> = new ColumnSpans<T>({
    isTable: computed(() => this.layout() === 'table'),
    resolved: this.columnModel.resolved,
    solvedWidths: this.columnModel.solvedWidths,
    pinLayout: this.columnModel.pinLayout,
    layout: this.columnModel.layout,
    labelColumn: this.labelColumn,
    drawn: this.columnWindow.columns,
    counts: this.rowModel.counts,
    itemsOf: (section) => this.rowModel.itemsOf(section),
    isFullWidth: (row) => this.fullWidthRows.isFullWidth(row),
  });
  /** @internal */
  protected readonly spanOver = spanOver;
  private readonly view = new GridView<T>({
    filterRow: this.hasFilterRow,
    columns: this.columnLists.shown,
    groups: this.columnModel.declaredGroups,
    resolved: this.columnModel.resolved,
    items: this.rowModel.items,
    rowLayout: this.rowLayout,
    sortKeys: this.rowModel.sortKeys,
    sortState: this.rowModel.sortState,
    filterWords: this.filtering.words,
    texts: this.texts,
    active: this.focus.active,
    hasMenu: (column) => this.menu.hasMenu(column),
    hasGroupMenu: (fragment) => this.menu.hasGroupMenu(fragment),
    layout: this.layout,
    baseRowHeight: this.baseRowHeight,
    rowBase: this.rowBase,
    viewportHeight: this.viewportRem,
    measuredHeaderBlock: computed(() => this.headerBlockPx() / this.rootFontSize()),
    measuredTopRows: computed(() => this.topRowsPx() / this.rootFontSize()),
    measuredBottomRows: computed(() => this.bottomRowsPx() / this.rootFontSize()),
    state: this.state,
    shownHeight: () => (this.growWithRows() ? shownHeight(this.host) / this.rootFontSize() : null),
    growWithRows: this.growWithRows,
    gridId: this.gridId,
    headerPlan: this.columnModel.headerPlan,
    pinLayout: this.columnModel.pinLayout,
    solvedWidths: this.columnModel.solvedWidths,
    movingIds: this.columnModel.movingIds,
    counts: this.rowModel.counts,
    stuckGroups: computed(() => this.stuckGroups.height()),
  });
  /** The group rows that stay in view while their rows scroll (#285). @internal */
  protected readonly stuckGroups: StuckGroups<T> = new StuckGroups<T>({
    items: this.rowModel.items,
    isGrouped: this.rowModel.rowGroups.isGrouped,
    canStick: computed(
      () => this.state() === 'rows' && !this.growWithRows() && !this.view.topUnstuck(),
    ),
    scrollTop: computed(() => this.dataScroll.top() / this.rootFontSize()),
    bodyInView: this.view.bodyInView,
    rowBase: this.rowBase,
    offsetOf: (index) => this.rowLayout.offsetOf(index),
    indexAt: (top) => this.rowLayout.indexAt(top),
    scrollTo: (top) => this.dataScroll.moveTo(top * this.rootFontSize()),
  });
  /** Values shown once for the rows that repeat them (#288). */
  private readonly rowRuns = new RowRuns<T>({
    items: this.rowModel.items,
    details: this.rowDetails,
    rows: this.rowLayout,
    spans: this.columnSpans,
    viewTop: computed(() =>
      this.growWithRows()
        ? null
        : this.dataScroll.top() / this.rootFontSize() + this.stuckGroups.height(),
    ),
  });
  private readonly pointerCells = new PointerCells<T>({
    ...this.dom,
    rootFontSize: this.rootFontSize,
    counts: this.rowModel.counts,
    columnModel: this.columnModel,
    topBlockHeight: computed(() => this.view.topBlockHeight() + this.stuckGroups.height()),
    bottomBlockHeight: this.view.bottomBlockHeight,
    dataTop: () => this.dataTop(),
    rowAt: (top) => this.rowLayout.indexAt(top),
    offsetOf: (row) => this.rowLayout.offsetOf(row),
  });
  /** What the drags over cells share. */
  private readonly cellDragPort: CellDragPort = {
    host: this.host,
    cells: this.pointerCells,
    gestures: this.gestures,
    gate: this.gate,
    cellTooltip: this.cellTooltip,
  };
  /** @internal */
  protected readonly rangeDrag = new RangeDrag({ ...this.cellDragPort, selection: this.marking });
  /** @internal */
  protected readonly rowDrag = new RowDrag({
    ...this.cellDragPort,
    gestures: {
      busy: computed(() => this.gestures.busy() && !this.rowMoving.isActive()),
    },
    rows: this.pointerCells,
    drawnRows: {
      bounds: () => this.boundsOfRows(),
      dataTop: () => this.dataTop(),
      placeOf: (key) => this.placeOfRow(key),
      drawn: (part) => this.rowMeasure.drawn(part),
    },
    moving: this.rowMoving,
    keyAt: (row) => this.rowModel.keys()[row],
    heightOf: (row) => this.rowLayout.heightOf(row),
    isRtl: () => this.isRtl(),
    rootFontSize: this.rootFontSize,
    afterRender: (run) => afterNextRender(run, { injector: this.injector }),
  });
  /** Repeats values over the rows below (#276). @internal */
  protected readonly fill = new CellFill<T>({
    ...this.cellDragPort,
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    columnModel: this.columnModel,
    selection: this.marking,
    isOn: this.marksCells,
    dragScrolls: computed(() => this.touchPointer() || this.penPointer()),
    counts: this.rowModel.counts,
    items: this.rowModel.items,
    rowsWithCells: (items) => this.fullWidthRows.rowsWithCells(items),
    mayWrite: (row, columnId) => this.mayWrite(row, columnId),
    isCovered: (row, columnId) => this.columnSpans.coveredIn(row).has(columnId),
    formulas: this.formulas,
    emit: (change) => this.changeCells(change),
  });
  /** Delete empties the marked cells (#281). */
  private readonly clearing = new CellClear<T>({
    intl: this.intl,
    announcer: this.announcer,
    columnModel: this.columnModel,
    selection: this.marking,
    isOn: this.marksCells,
    items: this.rowModel.items,
    mayWrite: (row, columnId) => this.mayWrite(row, columnId),
    emit: (change) => this.changeCells(change),
  });
  /** Takes back what the user changed in cells (#281). */
  private readonly history: CellHistory<T> = new CellHistory<T>({
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    columnModel: this.columnModel,
    isOn: this.canUndo,
    hasKeys: computed(() => this.layout() === 'table'),
    columns: this.columnLists.allResolved,
    rows: this.rowModel.source,
    counts: this.rowModel.counts,
    items: this.rowModel.items,
    rowKey: (row) => this.rowKey(row),
    emit: (change) => this.changeCells(change),
  });
  /** Tells when the user is done with a row (#281). */
  private readonly changedRows = new RowEditing<T>({
    host: this.host,
    isOn: this.rowEditing,
    focus: this.focus,
    staysOpen: () => this.editing.staysOpen() || this.notes.isOpen() || this.calculated.isOpen(),
    rows: this.rowModel.source,
    rowKey: (row) => this.rowKey(row),
    emit: (end) => {
      if (!end.isKept) {
        this.cellFlash.noteTakenBack(end.row);
      }
      this.rowEditEnd.emit(end);
    },
  });
  /** The rows with values that are drawn, and the columns: what flashes, and what is found. */
  private readonly drawnRows = computed(() => this.rowsWithValues());
  private readonly drawnColumns = computed(() => {
    const columns = this.columnModel.resolved();
    return this.layout() === 'cards'
      ? this.columnModel.cardColumns()
      : this.columnWindow
          .columns()
          .flatMap((item) => (item.kind === 'cell' ? [columns[item.position]] : []));
  });
  /** What `wj-grid-find` looks in, and how it goes to a cell (#882). */
  private readonly find = new FindPlaces<T>({
    ...this.dom,
    destroyRef: this.destroyRef,
    intl: this.intl,
    announcer: this.announcer,
    hasRows: computed(() => this.state() === 'rows'),
    rowModel: this.rowModel,
    rowKey: (row) => this.rowKey(row),
    columnModel: this.columnModel,
    isCards: computed(() => this.layout() === 'cards'),
    cardColumns: computed(() => {
      const { title, facts } = this.defaultCard();
      return title ? [title, ...facts] : facts;
    }),
    hasCardTemplate: computed(() => this.cardTemplate() !== undefined),
    columnSpans: this.columnSpans,
    isFullWidth: (row) => this.fullWidthRows.isFullWidth(row),
    isTextLocked: computed(() => {
      const hasMovableCards = this.layout() === 'cards' && this.columnModel.cardsHaveHandle();
      return this.touchPointer() && (this.hasMenuOfCells() || hasMovableCards);
    }),
    drawnRows: this.drawnRows,
    drawnColumns: this.drawnColumns,
    isEditing: (key, columnId) => this.editing.isEditing(key, columnId),
    scrolledPast: () => this.scrolledPast(),
    indexAt: (distance) => this.rowLayout.indexAt(distance / this.rootFontSize()),
    rowGrouping: this.rowGrouping,
    treeToggle: this.treeToggle,
    pager: this.pager,
    focus: this.focus,
    act: (run) => this.actFromOutside(run),
  });
  /** Shows which values changed (#284). */
  private readonly cellFlash = new CellFlash<T>({
    host: this.host,
    isOn: this.flashChanges,
    drawnRows: this.drawnRows,
    drawnColumns: this.drawnColumns,
    question: computed(() => this.remotePort()?.answered()),
    rows: this.rowModel.source,
    columns: this.columnLists.allResolved,
    rowKey: (row) => this.rowKey(row),
    isEditing: (key, columnId) => this.editing.isEditing(key, columnId),
    elementOf: ({ logicalRow }, columnId) => this.valueElement(logicalRow, columnId),
  });
  /** Copies the marked cells, and pastes on them (#277). */
  private readonly clipboard = new CellClipboard<T>({
    isDestroyed: () => this.destroyed,
    host: this.host,
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    ownFocusTarget: (target) => this.ownFocusTarget(target),
    gestures: this.gestures,
    columnModel: this.columnModel,
    selection: this.marking,
    items: this.rowModel.items,
    mayWrite: (row, columnId) => this.mayWrite(row, columnId),
    coveredIn: (row) => this.columnSpans.coveredIn(row),
    keys: this.rowModel.keys,
    groupText: (group, column) => this.groupText(group, column),
    isOn: this.marksCells,
    formulas: this.formulas,
    emit: (change) => this.changeCells(change),
  });
  /** Says the errors that come to the cells the user changed (#280). */
  private readonly cellErrors = new CellErrors<T>({
    intl: this.intl,
    announcer: this.announcer,
    columns: this.columnLists.allResolved,
    rows: this.rowModel.source,
    isCovered: (row, columnId) => this.columnSpans.coveredIn(row).has(columnId),
    rowKey: (row) => this.rowKey(row),
  });
  /** The notes of `wj-grid-notes` (#892). @internal */
  protected readonly notes = new NotePlaces(this.destroyRef, {
    intl: this.intl,
    announcer: this.announcer,
    rowKey: (row: T) => this.rowKey(row),
    allColumns: this.columnLists.allResolved,
    rows: this.rowModel.source,
    isFullWidth: (row: T) => this.fullWidthRows.isFullWidth(row),
    cellAt: (place) => this.dataCellAt(place),
    activeCell: () => (this.layout() === 'table' ? this.activeRowCell() : null),
    focusCell: () => this.focus.focusActiveCell(),
  });
  /** What `wj-grid-chart` draws of the grid (#891). */
  private readonly chart = new GridChart(this.destroyRef, {
    ...this.chartReads(),
    intl: this.intl,
    focusCell: () => this.focus.focusActiveCell(),
  });
  /** A cell may have a menu, by the app or for its note (#278, #892). @internal */
  protected readonly hasMenuOfCells = computed(
    () => this.cellMenu() !== false || this.notes.isOn(),
  );
  /** The active cell, when it is one of a row: not of a header, a group or a full-width row. */
  private readonly activeRowCell = computed(() => {
    const active = this.focus.active();
    if (active?.kind !== 'cell' || active.place.section === 'header') {
      return null;
    }
    const { section, index } = active.place;
    const { first } = this.columnSpans.at(active.row, active.column);
    const column = this.columnModel.resolved()[first];
    const row = this.rowModel.itemsOf(section)[index];
    const isRowWithCells = row !== undefined && isAppRow(row) && !this.isFullWidthAt(active.row);
    return column && isRowWithCells ? { column, row, section } : null;
  });
  /** What is wrong with the active cell. */
  private readonly activeError = computed(() => {
    const cell = this.activeRowCell();
    return cell && errorOf(cell.column, cell.row);
  });
  /** The note of the active cell. */
  private readonly activeNote = computed(() => {
    const cell = this.activeRowCell();
    return cell && this.notes.noteOf(cell.column, cell.row, cell.section);
  });
  /** What is wrong with a cell (#280). @internal */
  protected readonly errorOf = errorOf;
  /** Editing a cell (#279). @internal */
  protected readonly editing = new CellEditing<T>({
    ...this.dom,
    intl: this.intl,
    announcer: this.announcer,
    focus: this.focus,
    gestures: this.gestures,
    cellTooltip: this.cellTooltip,
    marks: this.marking,
    columnModel: this.columnModel,
    counts: this.rowModel.counts,
    rowAt: (index) => this.rowWithCellsAt(index),
    rowShownAt: (logicalRow) => this.rowShownAt(logicalRow),
    keys: this.rowModel.keys,
    isOn: computed(() => this.layout() === 'table' && this.state() === 'rows'),
    cellSelection: this.marksCells,
    errorId: `${this.gridId}-edit-error`,
    formulas: this.formulas,
    field: this.cellEditor,
    optionField: this.optionSearch,
    errorHandler: inject(ErrorHandler),
    fold: this.rowModel.textFold,
    render: () => this.changeDetector.detectChanges(),
    emit: (change) => this.changeCells(change),
  });
  /** What the marked cells offer in the menu of a cell (#278). */
  private readonly cellCommands = new CellCommands<T>(
    this.intl,
    this.marking,
    this.rowMarks,
    this.fill,
    this.clipboard,
  );
  /** The menu of a data cell (#278). @internal */
  protected readonly cellMenuState = new CellMenuState<T>({
    ...this.dom,
    cellMenu: this.cellMenu,
    isTable: computed(() => this.layout() === 'table'),
    menuElement: this.menuElement,
    columnModel: this.columnModel,
    cellTooltip: this.cellTooltip,
    focus: this.focus,
    selection: this.marking,
    rowMarks: this.rowMarks,
    commands: [this.editing, this.notes, this.cellCommands, this.chart, this.rowMoving],
    rowCommands: this.rowMoving,
    noteCommands: this.notes,
    isHandle: (column) => this.columnModel.resolved()[column]?.source.rowHandle === true,
    counts: this.rowModel.counts,
    rowAt: (index) => this.rowWithCellsAt(index),
    keys: this.rowModel.keys,
  });
  /** Both menus, of which one is open at most. */
  private readonly menus = {
    isOpen: () => this.menu.isOpen() || this.cellMenuState.isOpen(),
    close: () => {
      this.menu.close();
      this.cellMenuState.close();
    },
    closeMenu: () => {
      this.menu.closeMenu();
      this.cellMenuState.closeMenu();
    },
  };
  /** Right clicks and long presses (#278). @internal */
  protected readonly menuPress = new MenuPress({
    ...this.dom,
    openMenu: (cell, point) => {
      for (const drag of [this.drag, this.rowDrag, this.rangeDrag, this.fill]) {
        drag.giveUpPress();
      }
      const isFree = !this.gestures.busy();
      return isFree && (this.menu.openAt(cell, point) || this.cellMenuState.openAt(cell, point));
    },
    isCovered: () => this.menus.isOpen() || this.isDialogOpen(),
    swallowClick: () => this.gate.swallowNext(),
  });
  private readonly router = new KeyRouter({
    ownFocusTarget: (target) => this.ownFocusTarget(target),
    gestures: this.gestures,
    focus: this.focus,
    headerMenu: this.menu,
    cellMenu: this.cellMenuState,
    notes: this.notes,
    editing: this.editing,
    resizing: this.resizing,
    gapRows: this.gapRows,
    rowGrouping: this.rowGrouping,
    rowMoving: this.rowMoving,
    treeToggle: this.treeToggle,
    rowDetailToggle: this.rowDetailToggle,
    collapsing: this.collapsing,
    sorting: this.sorting,
    history: this.history,
    cellFill: this.fill,
    cellClear: this.clearing,
    clipboard: this.clipboard,
    rowMarks: this.rowMarks,
    cellSelection: this.marking,
    rowEditing: this.changedRows,
    selection: this.selection,
  });

  // ----- What the template renders, from GridView -----

  /** A header has a menu. @internal */
  protected readonly anyMenu = this.view.anyMenu;
  /** A group cell has a menu (#449). @internal */
  protected readonly anyGroupMenu = this.view.anyGroupMenu;
  /** The group rows above the leaf header row (#264). @internal */
  protected readonly groupRows = this.view.groupRows;
  /** The header row's height in rem. @internal */
  protected readonly headerHeight = this.view.headerHeight;
  /** The filter row's least height in rem. @internal */
  protected readonly filterRowHeight = FILTER_ROW_HEIGHT;
  /** The number of header rows, for the ARIA row indexes. @internal */
  protected readonly headerRowCount = this.view.headerRowCount;
  /** The header rows and the filter row, for the ARIA row indexes (#273). @internal */
  protected readonly rowsAboveBody = this.view.rowsAboveBody;
  /** The header rows and the top rows scroll with the data on a low grid (#605). @internal */
  protected readonly topUnstuck = this.view.topUnstuck;
  /** The header rows and the top rows, in rem: the scroll padding at the top (#270). @internal */
  protected readonly topBlockHeight = this.view.topBlockHeight;
  /** The bottom rows, in rem: the scroll padding at the bottom (#270). @internal */
  protected readonly bottomBlockHeight = this.view.bottomBlockHeight;
  /** The bottom rows follow the data on a short grid (#270, D11). @internal */
  protected readonly bottomUnstuck = this.view.bottomUnstuck;
  /** The rows to render, in data order. @internal */
  protected readonly rendered = this.view.rendered;
  /** @internal */
  protected readonly bodyPadding = this.view.bodyPadding;

  /**
   * Measures rows sized by their content and keeps the rows in view in place (#268, D6, D8).
   *
   * @internal
   */
  protected readonly rowMeasure = new RowMeasure({
    host: this.host,
    layout: this.rowLayout,
    rootFontSize: this.rootFontSize,
    bodyHeight: () => this.view.bodyInView(),
    dataScroll: this.dataScroll,
    activeIndex: () => this.activeDataIndex(),
    scrolled: () => this.onScroll(),
    growWithRows: this.growWithRows,
  });
  /** Shows the detail the user opens, and all of one taller than the view (#287). */
  private readonly detailScroll = new DetailScroll({
    host: this.host,
    growWithRows: this.growWithRows,
    rowLayout: this.rowLayout,
    covered: () => {
      const rem = this.rootFontSize();
      const top = this.view.topBlockHeight() + this.stuckGroups.height();
      return { top: top * rem, bottom: this.view.bottomBlockHeight() * rem };
    },
    elementOf: (key, part) => this.rowMeasure.elementOf(key, part),
  });
  /** Keeps the rows in view in place when the app changes its rows (#282, D4). */
  private readonly rowAnchoring = new RowAnchoring({
    host: this.host,
    dataScroll: this.dataScroll,
    bodyHeight: () => this.view.bodyInView(),
    growWithRows: this.growWithRows,
    isDragging: () => this.rowDrag.isActive() || this.rangeDrag.isActive() || this.fill.isActive(),
  });
  /** Keeps the user's place when the table turns into cards or back (#328, D12). */
  private readonly layoutSwitch = new LayoutSwitch({
    host: this.host,
    injector: this.injector,
    rowLayout: this.rowLayout,
    rowMeasure: this.rowMeasure,
    counts: this.rowModel.counts,
    rootFontSize: this.rootFontSize,
    growWithRows: this.growWithRows,
    dataScroll: this.dataScroll,
    gestures: this.gestures,
    menus: this.menus,
    focus: this.focus,
    scrolled: () => this.onScroll(),
  });
  /** What each shown header binds besides its column. @internal */
  protected readonly headers = this.view.headers;
  /** The header descriptions, as hidden elements for `aria-describedby` (#451). @internal */
  protected readonly descriptions = this.view.descriptions;

  // The registrations below run in this order, which is fixed: an effect registered first runs
  // first, so the gesture of a removed column ends before its menu closes and takes focus. See
  // "Behaviour that must not move" in src/grid/README.md.
  constructor() {
    // For the components an app places next to the grid.
    this.registerPorts();
    // Bindings: the ports that read state built after them.
    this.menuStatus.bind(this.menus);
    this.viewMetrics.bind(this.view);
    this.headerTexts.bind(this.view);
    this.gestures.register([
      this.resizing,
      this.drag,
      this.moving,
      this.rowMoving,
      this.rowDrag,
      this.rangeDrag,
      this.fill,
    ]);

    this.listenToDateFields();

    // After the first render: the API, the first measure, the size observer, widget focus.
    afterNextRender(() => {
      this.apiReady.emit(this.api);
      // Before the observer's first report, so a narrow grid shows its cards in the next render.
      this.applyWidth(this.host.offsetWidth, this.host.clientWidth);
      this.measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver((entries) => this.onResize(entries));
        observer.observe(this.host);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
      this.focus.observeWidgets();
    });
    afterRenderEffect(() => this.lookAround());
    afterRenderEffect(() => this.showRowLine());
    afterRenderEffect(() => this.showLiftedColumns());
    afterRenderEffect(() => this.showLiftedRow());

    this.destroyRef.onDestroy(() => this.stop());

    // A gesture whose column left the shown columns (removed, or hidden by `hideBelow`) ends
    // silently; columns replaced with the same ids leave it running.
    effect(() => {
      const ids = new Set(this.columnModel.resolved().map((column) => column.id));
      untracked(() => this.endGestureWithout(ids));
    });

    // The open menu closes when its column is no longer shown or its group fragment left the
    // header plan (focus falls to the active cell), or it has no items left (to its cell); rows,
    // sort, widths and language leave it open (#449, D10).
    effect(() => {
      const empty = this.menu.menuItemsOf().every((items) => items.length === 0);
      untracked(() => {
        if (this.menu.menuTarget() !== null && empty) {
          this.menu.closeMenu();
        }
      });
    });

    // The menu of a cell closes when its row or its column is gone (#278).
    effect(() => {
      if (this.cellMenuState.isStale()) {
        untracked(() => this.cellMenuState.closeMenu());
      }
    });

    // An error the app tells of a cell the user changed is announced, whenever it comes (#280).
    effect(() => this.cellErrors.check());
    this.destroyRef.onDestroy(() => this.cellErrors.stop());

    this.followLoads();

    // Editing ends when its row or its column is gone (#279).
    effect(() => {
      if (this.editing.isStale()) {
        untracked(() => this.editing.dropStale());
      }
    });

    // A range of cells ends for good when its rows, its columns or the active cell change (#276).
    effect(() => {
      this.marking.isStale();
      untracked(() => this.marking.dropStale());
    });

    this.followMovedRows();

    // Copying and pasting are the grid's only while cells can be marked (#277).
    effect((onCleanup) => {
      if (this.marksCells()) {
        onCleanup(this.clipboard.listen());
      }
    });

    // The app hears of the marked cells once per change, and not while a drag goes on.
    let emitted: WjGridCellRange<T> | null = null;
    effect(() => {
      const range = this.marking.range();
      if (!this.marking.isPreviewing() && !isSameRange(range, emitted)) {
        emitted = range;
        untracked(() => this.cellRangeChange.emit(range));
      }
    });

    // The filter dialog closes, writing nothing, when its column can no longer be filtered (#273).
    effect(() => {
      const dialog = this.filterDialogElement();
      if (dialog && this.filterDialog.isStale()) {
        untracked(() => dialog.close());
      }
    });

    // A table turned into cards, or back: after the two effects above, so the gesture and the menu
    // of a column that left with the switch end as they do without one.
    effect(() => {
      const rows = {
        layout: this.layout(),
        offsets: this.rowLayout.rowOffsets(),
        keys: this.rowModel.sectionKeys().data,
        rem: this.rootFontSize(),
        viewportHeight: this.viewportHeight(),
      };
      untracked(() => this.layoutSwitch.rowsChange(rows));
    });

    // The app changed its rows: after the layout switch, which keeps its own place.
    effect(() => {
      const { rowModel } = this;
      const rows = {
        source: rowModel.source(),
        items: rowModel.items(),
        keys: rowModel.keys(),
        offsets: this.rowLayout.rowOffsets(),
        openDetails: this.rowDetails.openKeys(),
        active: untracked(() => this.activeDataIndex()),
        rem: this.rootFontSize(),
        layout: this.layout(),
        view: [
          rowModel.sortKeys(),
          rowModel.effectiveFilters(),
          rowModel.effectiveCombinedFilter(),
          rowModel.quickWords(),
          this.rowFilter(),
          rowModel.rowGroups.shownColumns(),
          this.pager.range()?.start,
          // Rows of a server are of another view only when its answer is there.
          this.remotePort()?.answered(),
        ],
      };
      untracked(() => this.rowAnchoring.rowsChange(rows));
    });

    // The top block sticks, or no longer does: after the layout switch, which reads the position
    // as drawn and may set another one. The height tells when a hidden grid is shown again.
    effect(() => {
      this.view.bodyStart();
      this.rootFontSize();
      this.viewportHeight();
      untracked(() => this.dataScroll.bodyStartChanges());
    });

    // Rows of a server: asked for after the render, when a paginator is bound.
    // First what is missing among the rows, then more of them.
    this.contentQueue.start();
    this.remoteLink.start();

    // Focus follows the active cell after each render that changes the DOM under it.
    afterRenderEffect(() => {
      // Runs again when the rows, the columns, the state or the layout change the DOM under the active cell.
      this.columnModel.resolved();
      this.columnWindow.columns();
      this.rendered();
      this.rowModel.topRows();
      this.rowModel.bottomRows();
      this.state();
      this.layout();
      // Reads the active cell too.
      this.focus.sync();
    });

    // The detail the user opened comes into view once it has its height (#287, D4).
    afterRenderEffect(() => this.detailScroll.settle());

    effect(() => this.history.forgetWritten());

    // The tooltip of the focused cell follows its error (#280) and its note (#892), which the cell
    // has after the render, and comes back when the cell is no longer edited.
    afterRenderEffect(() => {
      this.activeError();
      this.activeNote();
      this.editing.edited();
      untracked(() => this.focus.refreshTooltip());
    });
    // After the focus went where it belongs.
    afterEveryRender(() => this.cellTooltip.onRender());

    // Values that changed, once the render shows them (#284).
    afterRenderEffect({
      earlyRead: () => this.cellFlash.changedElements(),
      write: (elements) => this.cellFlash.flash(elements()),
    });

    // After focus went where it belongs, and the rows have what the app wrote (#281).
    afterRenderEffect(() => {
      this.changedRows.track();
      untracked(() => this.changedRows.settle());
    });

    // Dev warnings: inputs a developer should fix.
    if (isDevMode()) {
      warnInDevMode({
        showFilterRow: this.showFilterRow,
        filters: this.filters,
        canAskBoth: this.rowModel.canAskBoth,
        combinedFilter: this.combinedFilter,
        columns: this.columns,
        dataColumns: this.dataColumns,
        flashChanges: this.flashChanges,
        parentId: this.parentId,
        lazyChildren: this.lazyChildren,
        isTree: this.rowModel.treeRows.isOn,
        hasRowDetails: computed(() => this.detailTemplate() !== undefined),
        movesRows: computed(() => this.moveRows() !== false),
        rowExchange: this.rowExchange,
        exchangeGrids: this.rowExchanging.others,
        hasCellMenu: computed(() => this.cellMenu() !== false),
        fullWidthProblem: this.fullWidthRows.problem,
        groupBy: this.groupBy,
        circularRows: computed(() =>
          this.rowModel.treeRows.isOn() ? this.rowModel.treeRows.links().circular : [],
        ),
        rowSelection: this.rowSelection,
        selectOnClick: this.selectOnClick,
        cellSelection: this.cellSelection,
        // Those of the app, as the columns that are checked with them.
        columnGroups: this.columnGroups,
        order: this.order,
        widths: this.widths,
        ariaLabel: this.ariaLabel,
        ariaLabelledby: this.ariaLabelledby,
        initialState: this.initialState,
        sectionKeys: this.everyPageKeys,
        items: this.rowModel.items,
        rowMinHeight: this.rowMinHeight,
        baseRowHeight: this.baseRowHeight,
        cardBelow: this.cardBelow,
        growWithRows: this.growWithRows,
        rowsHeight: computed(() => this.rowLayout.total() * this.rootFontSize()),
        resolved: this.columnModel.resolved,
        alwaysShown: this.columnLists.alwaysShown,
        hasRowId: computed(() => this.rowId() !== undefined),
        groupRows: this.groupRows,
        host: this.host,
      });
      warnWithoutComponents(this.formulas, this.pivoting);
    }
  }

  /** The grid is destroyed: nothing is left running or pending. */
  private stop(): void {
    const gestures = [this.rowDrag, this.rowExchanging, this.rangeDrag, this.fill];
    const parts = [...gestures, this.menuPress, this.editing];
    parts.forEach((part) => part.destroy());
    this.destroyed = true;
    this.cellTooltip.hideTooltip();
    this.announcer.cancel();
    this.gestures.endGesture('cancel');
  }

  /** What the app allows, but not while the grid is pivoted. */
  private unlessPivoted(isOn: Signal<boolean>): Signal<boolean> {
    return computed(() => isOn() && !this.isPivoted());
  }

  /** The marked cells, and the rows and the columns as a chart needs them (#891). */
  private chartReads(): Pick<ChartPort, 'marked' | 'source'> {
    const { marked, source } = new ChartReads<T>({
      columnModel: this.columnModel,
      rowModel: this.rowModel,
      selection: this.marking,
      fullWidthRows: this.fullWidthRows,
      pivot: this.pivoting.shown,
      rowKey: (row) => this.rowKey(row),
      coveredIn: (row) => this.columnSpans.coveredIn(row),
    });
    return { marked, source };
  }

  /** Gives the components next to the grid what each needs of it. */
  private registerPorts(): void {
    registerGridPorts(this, {
      pager: this.pager,
      sort: this.sortControl,
      quickFilter: this.quickFiltering,
      combinedFilter: this.combinedFiltering,
      find: this.find,
      notes: this.notes.port,
      chart: this.chart.port,
      calculatedColumns: this.calculated.port,
      formulas: this.formulas.port,
      status: this.status,
      panel: this.panel,
      pivot: this.pivoting.port,
    });
  }

  /** Loads follow the rows of the app and the groups: what comes, and what goes (#286, D6; #785). */
  private followLoads(): void {
    effect(() => this.childLoads.follow());
    this.destroyRef.onDestroy(() => this.childLoads.stop());
    effect(() => this.contentLoads.follow());
    this.destroyRef.onDestroy(() => this.contentLoads.stop());
  }

  /** Inputs are set, nothing is rendered yet: the saved state is shown on the first render. */
  ngOnInit(): void {
    this.hasInputs.set(true);
    this.gridState.restoreInitial(this.initialState());
  }

  /** The user sorted or filtered: `stateChange`, and a paginator shows its first page (#269, D5). */
  private viewChangedByUser(): void {
    this.gridState.written();
    this.pager.viewChanged();
  }

  /** One dialog at a time, of the grid or of a component next to it; `false` with one open. */
  private openDialog(open: () => void): boolean {
    const others = [this.notes, this.calculated, this.combinedFiltering];
    if (this.destroyed || this.isDialogOpen() || others.some((other) => other.isOpen())) {
      return false;
    }
    open();
    return true;
  }

  /** Focus on a header, which scrolls into view once it is drawn; cards have none. */
  private focusHeaderOf(columnId: string): void {
    const column = this.columnModel.resolved().findIndex(({ id }) => id === columnId);
    // Into the grid first: it never takes the focus from what is outside, as a button of the app.
    this.focus.focusActiveCell();
    if (this.layout() !== 'cards' && column >= 0) {
      this.focus.activate({ row: 0, column }, { claimFocus: true, reveal: 'nearest' });
    }
  }

  /** What has focus now: where it goes back when a dialog the app opened closes. */
  private focusedElement(): HTMLElement | null {
    const element = focusedFrom(this.host);
    return element instanceof HTMLElement ? element : null;
  }

  /** Without a height of its own the host is as tall as its rows, and soon taller than the window. */
  private isAsTallAsRows(): boolean {
    const { clientHeight, scrollHeight, ownerDocument } = this.host;
    const table = this.host.querySelector<HTMLElement>(':scope > .table');
    const isFilled = (table?.offsetHeight ?? 0) + 1 >= clientHeight;
    const windowHeight = ownerDocument.defaultView?.innerHeight ?? Infinity;
    return isFilled && scrollHeight <= clientHeight && clientHeight > windowHeight;
  }

  /** Whether one of these data rows is in view, or less than one height below it (#785, D4). */
  private isInReach(first: number, last: number): boolean {
    const height = this.viewportRem();
    const top = this.dataScroll.top() / this.rootFontSize();
    const end = this.rowLayout.offsetOf(last) + this.rowLayout.heightOf(last);
    const isNear = this.rowLayout.offsetOf(first) < top + 2 * height && end > top;
    // A hidden grid has no height, and nothing in view.
    return height > 0 && (this.growWithRows() || isNear);
  }

  /** @internal */
  protected onScroll(): void {
    this.scrollTop.set(this.host.scrollTop);
    this.scrollLeft.set(this.host.scrollLeft);
    this.viewportHeight.set(this.host.clientHeight);
    this.cellTooltip.onScroll();
  }

  /**
   * The host resized. A grid that grows with its rows changes height with every data change and
   * measure: that alone neither measures again nor ends a gesture (D9).
   */
  private onResize([entry]: readonly ResizeObserverEntry[]): void {
    // The border box, fractional and untouched by transforms: the grid's own scrollbar coming or
    // going must not cross a `hideBelow`.
    const width = entry.borderBoxSize[0]?.inlineSize ?? this.host.offsetWidth;
    const changed = !this.growWithRows() || width !== this.hostWidth();
    this.applyWidth(width, entry.contentBoxSize[0]?.inlineSize ?? this.host.clientWidth);
    if (changed) {
      this.measureAfterResize();
    }
  }

  /** The border box, and the content box less the scrollbar, which the columns share (#264, D1). */
  private applyWidth(width: number, contentWidth: number): void {
    this.hostWidth.set(width);
    this.contentWidth.set(contentWidth);
  }

  /** The header rows grow when a label wraps (#268, D10). @internal */
  protected onHeaderHeight(px: number): void {
    this.headerBlockPx.set(px);
    this.measureAfterResize();
  }

  /** A width drag needs no new measure. @internal */
  protected measureAfterResize(): void {
    if (this.gestures.current()?.onHostResize() ?? true) {
      this.measure();
    }
  }

  /** Reads the scroll position, the size of the box that scrolls and the root font size. */
  private measure(): void {
    this.onScroll();
    this.rootFontSize.set(
      Number.parseFloat(getComputedStyle(this.host.ownerDocument.documentElement).fontSize) || 16,
    );
  }

  /** The index of the data row with the focus, on a cell or its detail; negative without one. */
  private activeDataIndex(): number {
    const active = rowOfFocus(this.focus.active());
    return active ? dataIndexOf(active.place, this.rowModel.counts()) : -1;
  }

  /** @internal */
  protected rowKey(row: T): unknown {
    return this.rowId()?.(row) ?? row;
  }

  private setAllRowGroupsOpen(isOpen: boolean): void {
    if (!this.destroyed) {
      this.rowGrouping.setAllOpen(isOpen);
    }
  }

  private setAllRowsOpen(isOpen: boolean): void {
    if (!this.destroyed) {
      this.treeToggle.setAllOpen(isOpen);
    }
  }

  /** The place of a row in the tree; `null` without a tree (#286). @internal */
  protected treeNodeOf(row: T): TreeRow<T> | null {
    const { treeRows } = this.rowModel;
    return treeRows.isOn() ? treeRows.nodeWith(this.rowKey(row)) : null;
  }

  /**
   * Whether a row shows only for the ones under it, as the filters leave it out (#286, D3).
   *
   * @internal
   */
  protected isContextRow(item: DataItem<T>): boolean {
    const { treeRows } = this.rowModel;
    return treeRows.isOn() && isAppRow(item) && treeRows.isContext(this.rowKey(item));
  }

  /** What is said of a row of a server's tree with nothing under it; `null` of a group (#885). */
  private emptyTextOf(key: unknown): string | null {
    const { treeRows } = this.rowModel;
    const node = treeRows.isOn() ? treeRows.nodeWith(key) : null;
    return node && this.texts().rowTreeEmpty(this.rowLabel(node.row));
  }

  /** What names a row for its toggle: its header cell, else what is beside the toggle. @internal */
  protected rowLabel(row: T): string {
    return this.columnModel.rowName()(row) || (this.nameColumn()?.text(row) ?? '');
  }

  /** What a displayed row selects instead of itself; `null` when it does not (#285, #286). */
  private selectableGroup(key: unknown): SelectableGroup | null {
    const tree = this.selectableTree();
    const node = tree?.nodeWith(key);
    if (tree && node) {
      return tree.selectableFrom(node, this.selection.isSelected(key) === true);
    }
    const { rowGroups } = this.rowModel;
    const selectsGroups = this.rowSelection() === 'multiple' && this.rowGroupSelection();
    const group = selectsGroups ? rowGroups.groupWith(key) : null;
    if (group === null) {
      return null;
    }
    const { isComplete } = group;
    // Asked at each render, so only up to the first row that can be selected.
    if (isComplete && !group.rows.some((row) => this.fullWidthRows.hasCells(row))) {
      return null;
    }
    const keys = (): readonly unknown[] =>
      this.fullWidthRows.rowsWithCells(group.rows).map((row) => this.rowKey(row));
    return { keys, isSpread: rowGroups.isOpen(group), isInTree: false, isComplete };
  }

  /** Rows that came under a selected one of a server's tree are selected too (#885, D13). */
  private selectUnderSelected(came: readonly unknown[]): void {
    const tree = this.selectableTree();
    this.selection.addSilently(tree?.underSelected(came, this.selectedKeys()) ?? []);
  }

  /** Why the checkbox of a group, or of a row of a tree, does nothing; `null` when it does (#785, D9). @internal */
  protected selectorProblem(item: DataItem<T>): string | null {
    return this.selection.problemOf(this.itemKey(item));
  }

  /** The key of a displayed row, a group's too (#285). @internal */
  protected itemKey(item: DataItem<T>): unknown {
    return isAppRow(item) ? this.rowKey(item) : item.key;
  }

  /** A displayed row with the cells of a group; `null` for any other. @internal */
  protected groupItemOf(item: DataItem<T>): GroupRow<T> | GroupFooter<T> | null {
    return item instanceof GroupRow || item instanceof GroupFooter ? item : null;
  }

  /** @internal */
  protected isFullWidthItem(item: DataItem<T>): boolean {
    return isGap(item) || (isAppRow(item) && this.fullWidthRows.isFullWidth(item));
  }

  /** The row for what is not loaded of a group or under a row (#785, #885). @internal */
  protected gapOf(item: DataItem<T>): GapItem<T> | null {
    return isGap(item) ? item : null;
  }

  /** What is in the one cell of that row. */
  private gapText({ contentKey }: GapItem<T>): string {
    const { text, button } = this.contentLoads.faceOf(contentKey);
    return [text, button].filter(Boolean).join(' ');
  }

  /** A row at the end of a group, or the last one of a pivot; `null` for a group. @internal */
  protected endOf(item: GroupItem<T>): GroupEnd<T> | null {
    return item instanceof GroupEnd ? item : null;
  }

  /** The last row of a pivot, among the pinned rows (#888). @internal */
  protected isTotalRow(item: PinnedItem<T>): item is TotalRow<T> {
    return item instanceof GroupEnd;
  }

  /** `aria-expanded` of a group; `null` for what does not open. @internal */
  protected groupExpanded(item: GroupItem<T>): boolean | null {
    const { rowGroups } = this.rowModel;
    return item instanceof GroupRow && rowGroups.canOpen(item) ? rowGroups.isOpen(item) : null;
  }

  /** `aria-selected` of a data row: of a group row when all its rows are selected. @internal */
  protected isRowSelected(item: DataItem<T>): boolean | null {
    if (isAppRow(item)) {
      const isPickable = !this.fullWidthRows.isFullWidth(item);
      return isPickable ? this.selection.isSelected(this.rowKey(item)) : null;
    }
    const part = item instanceof GroupRow ? this.selection.groupPart(item.key) : null;
    return part === null ? null : part === 'all';
  }

  /** What a cell of a group row or footer says: the label and the total of its column, or only that. */
  private groupText(item: GroupItem<T>, column: WjGridResolvedColumn<T>): string {
    const total = this.rowModel.rowGroups.shownTotal(item, column);
    const isLabel = this.columnModel.resolved()[this.labelColumn()] === column;
    return isLabel ? [this.itemLabel(item), total].filter(Boolean).join(' ') : total;
  }

  /** "Ward 3 (12)". @internal */
  protected groupLabel(group: GroupRow<T>): string {
    const value = this.rowModel.rowGroups.texts.labelOf(group);
    return this.texts().rowGroupLabel(value, group.count);
  }

  /** "Total of Ward 3", or only "Total" for the last row of a pivot. @internal */
  protected endLabel(end: GroupEnd<T>): string {
    return end.kind === 'total'
      ? (end as TotalRow<T>).label
      : this.texts().rowGroupFooter(this.rowModel.rowGroups.texts.labelOf(end.group));
  }

  private itemLabel(item: GroupItem<T>): string {
    if (isGap(item)) {
      return this.gapText(item);
    }
    return item instanceof GroupRow ? this.groupLabel(item) : this.endLabel(item);
  }

  /** @internal */
  protected groupLabelContext(group: GroupRow<T>): WjGridRowGroupLabelContext<T> {
    return {
      $implicit: this.rowModel.rowGroups.texts.labelOf(group),
      text: this.groupLabel(group),
      columnId: group.columnId,
      count: group.count,
      rows: group.rows,
    };
  }

  /** The totals on the card of a group or of its footer (#285, D5, D6). @internal */
  protected groupFacts(item: GroupItem<T>): readonly { header: string; text: string }[] {
    return this.columnModel
      .cardColumns()
      .map((column) => ({
        header: column.header,
        text: this.rowModel.rowGroups.shownTotal(item, column),
      }))
      .filter(({ text }) => text !== '');
  }

  /**
   * `aria-expanded` of the cell or the card with the toggle: of the tree, or of the detail.
   *
   * @internal
   */
  protected expandedOf(row: T, node: TreeRow<T> | null, opensDetail: boolean): boolean | null {
    if (node) {
      return this.treeToggle.expanded(node);
    }
    return opensDetail ? this.rowDetailToggle.expanded(row) : null;
  }

  /** The name of the detail of a drawn row; only rows of the app have one. @internal */
  protected detailLabel(item: DataItem<T>): string | null {
    return isAppRow(item) ? this.rowDetailToggle.labelOf(item) : null;
  }

  /** @internal */
  protected classOfRow(row: DataItem<T>, index: number): WjGridClass {
    return isAppRow(row) ? this.rowClass()?.(row, index) : undefined;
  }

  /** A note as assistive technology reads it. @internal */
  protected spokenNote(note: string): string {
    return this.texts().cellNote(this.notes.inOneLine(note));
  }

  /** What assistive technology says of a cell after its value (#883; #887, D21). @internal */
  protected descriptionOf(
    column: WjGridResolvedColumn<T>,
    row: T,
    note: string | null,
  ): string | null {
    const spoken = column.rowHeader && note ? this.spokenNote(note) : null;
    const formula = this.formulas.descriptionOf(column, row);
    return spoken && formula ? `${spoken}, ${formula}` : (spoken ?? formula);
  }

  /** The ids of what names a cell with a button: its label and its marks (#293). @internal */
  protected labelsOf(labelId: string): string {
    return [labelId, `${labelId}-error`, `${labelId}-changed`, `${labelId}-note`].join(' ');
  }

  /** @internal */
  protected classOfCell(column: WjGridResolvedColumn<T>, row: T): WjGridClass {
    return this.cellClass()?.(column.value(row), row, column.source);
  }

  /**
   * 0 for the active cell, -1 for the others; no Tab stop while loading or failed. A card is the
   * active one by its row alone: the focus keeps its table column aside (#328, D9).
   *
   * @internal
   */
  protected tabIndexOf(row: number, column: number, lastColumn = column): number {
    const active = this.focus.active();
    if (!active || !this.hasTabStop()) {
      return -1;
    }
    const isActiveColumn =
      this.layout() === 'cards' ||
      (active.kind === 'cell' && isInSpan({ first: column, last: lastColumn }, active.column));
    return active.kind === 'cell' && active.row === row && isActiveColumn ? 0 : -1;
  }

  /** Ends the gesture of a column that is not among the shown ones. */
  private endGestureWithout(shownIds: ReadonlySet<string>): void {
    const owner = this.gestures.current();
    const draft = this.columnModel.draft();
    // A group resize also ends when one of the columns it changes left.
    const staleDraft = !!draft && Object.keys(draft.widths).some((id) => !shownIds.has(id));
    if (owner) {
      const id = owner.columnId();
      if ((id !== null && !shownIds.has(id)) || staleDraft) {
        this.gestures.endGesture('cancel');
      }
      return;
    }
    // Not expected: every path that releases a dragged press finishes it in the same step.
    if (staleDraft) {
      this.resizing.finishResize();
    }
  }

  /** A move ends when its rows go or a sort comes; the app's rows may show one it was asked for. */
  private followMovedRows(): void {
    effect(() => {
      this.rowMoving.isStale();
      this.rowModel.keys();
      untracked(() => {
        this.rowMoving.dropStale();
        this.rowMoving.noteRows();
      });
    });
  }

  /** The cells of a dragged column follow the pointer, those a render has just drawn too (#947). */
  private showLiftedColumns(): void {
    if (this.drag.isDragging()) {
      this.drag.picture();
      this.columnModel.resolved();
      this.columnWindow.columns();
      this.rendered();
      this.rowModel.topRows();
      this.rowModel.bottomRows();
      untracked(() => this.drag.showLifted());
    }
  }

  /** So does a dragged row, at the place a render has just given it (#947). */
  private showLiftedRow(): void {
    if (this.rowDrag.isActive()) {
      this.rendered();
      untracked(() => this.rowDrag.showLifted());
    }
  }

  /**
   * Scrolls to the place the user chose for rows, up or down only: the line is as wide as the rows.
   * Not when the line moves by itself: the user may have scrolled on to the next place.
   */
  private showRowLine(): void {
    const line = this.rowMoving.choice() && untracked(this.rowLine)?.nativeElement;
    if (line) {
      const { scrollLeft } = this.host;
      scrollToNearest(this.host, line);
      this.host.scrollLeft = scrollLeft;
    }
  }

  private startOfLabel(): number {
    const label = this.columnModel.resolved()[this.labelColumn()];
    if (this.layout() === 'cards' || !label) {
      return 0;
    }
    const widths = this.columnModel.solvedWidths().slice(0, this.labelColumn());
    const start = widths.reduce((sum, width) => sum + width, 0);
    const isStuck = this.columnModel.pinLayout().side.get(label.id) === 'start';
    // A pinned one stays in view while the rows, and the line with them, scroll.
    return isStuck ? start + Math.abs(this.scrollLeft()) / this.rootFontSize() : start;
  }

  /** The rows on all pages; `null` when a server does not say how many there are. */
  private knownRowCount(): number | null {
    const remote = this.remotePort();
    return remote === null ? this.rowModel.rowCount() : (remote.count()?.rowCount ?? null);
  }

  /** Tells whether the detail that may be around the grid holds it directly, or in another cell. */
  private lookAround(): void {
    const detail = this.enclosingDetail;
    // Again each time the user goes in: a component of the app may put the grid there later.
    detail?.isEntered();
    if (detail !== null && this.host.parentElement !== null) {
      const around = this.host.parentElement.closest(FOCUS_CELLS);
      this.isControlOfDetail.set(around === detail.cell);
    }
  }

  private isEnteredWith(detail: EnclosingDetail): boolean {
    return this.isControlOfDetail() === true && detail.isEntered();
  }

  /** Whether the user went into the detail of a row, and has not left it (#287, D8). @internal */
  protected isDetailEntered(row: number): boolean {
    const active = this.focus.active();
    return active?.kind === 'detail' && active.row === row && active.mode === 'interaction';
  }

  /** How a data cell that shares its value with the rows beside it is drawn (#288). @internal */
  protected runOf(column: WjGridResolvedColumn<T>, logicalRow: number): RunCell | null {
    return this.rowRuns.cellAt(column, this.dataIndexAt(logicalRow));
  }

  /** The number of a row, `''` without one (#883). @internal */
  protected rowNumberOf(row: T, logicalRow: number, section: RowSection): string {
    return this.rowNumbers.textOf(row, section === 'data' ? this.dataIndexAt(logicalRow) : null);
  }

  private dataIndexAt(logicalRow: number): number {
    return logicalRow - rowOf('data', 0, this.rowModel.counts());
  }

  /** 0 for the active detail, -1 for the others (#287). @internal */
  protected tabIndexOfDetail(row: number): number {
    const active = this.focus.active();
    return active?.kind === 'detail' && active.row === row && this.hasTabStop() ? 0 : -1;
  }

  /**
   * 0 for the active group cell, -1 for the others; no Tab stop while loading or failed.
   *
   * @internal
   */
  protected tabIndexOfGroup(key: string): number {
    if (!this.hasTabStop()) {
      return -1;
    }
    return this.view.activeFragmentKey() === key ? 0 : -1;
  }

  /** 0 for the active cell of the filter row, -1 for the others (#273, D18). @internal */
  protected tabIndexOfFilter(columnId: string): number {
    const active = this.focus.active();
    const isActive = active?.kind === 'filter' && active.columnId === columnId;
    return isActive && this.hasTabStop() ? 0 : -1;
  }

  /**
   * A value of the filter row cannot be read: said, and shown while its cell has focus (D13).
   *
   * @internal
   */
  protected onFilterProblem(columnId: string, header: string, message: string | null): void {
    if (message === null) {
      this.cellTooltip.hideOf(this.dom.filterCellOf(columnId));
      return;
    }
    this.announcer.announce(`${this.texts().filterTitle(header)}. ${message}`);
    // The tooltip reads the cell, which has the message after this render.
    afterNextRender(
      () => {
        const cell = this.dom.filterCellOf(columnId);
        if (cell?.contains(focusedFrom(this.host))) {
          this.cellTooltip.showTooltip(cell, 'focus');
        }
      },
      { injector: this.injector },
    );
  }

  /** @internal */
  protected onKeydown(event: KeyboardEvent): void {
    this.isKeyLast = true;
    this.menuPress.onKeydown();
    // The key that chose an item of a menu may have asked for the move.
    if (!event.defaultPrevented) {
      this.rowMoving.forgetAsked();
    }
    const wasHandled = event.defaultPrevented;
    this.router.route(event);
    if (event.key === 'Escape' && event.defaultPrevented && !wasHandled) {
      // A Material dialog around the grid closes on any Escape it hears of.
      event.stopPropagation();
    }
  }

  /** @internal */
  protected onPointerDown(event: PointerEvent): void {
    this.isKeyLast = false;
    this.touchPointer.set(event.pointerType === 'touch');
    this.penPointer.set(event.pointerType === 'pen');
    this.gate.clear();
    this.rowMoving.forgetAsked();
    this.selection.notePress();
    // A press outside an open menu has closed it by now; one inside is the menu's.
    if (!this.menus.isOpen()) {
      this.marking.notePress();
    }
    this.menuPress.onPointerDown(event);
    const cell = this.ownCell(event.target);
    this.gate.press(cell);
    // A header drags its column, a group cell its group (#447).
    const pressed = this.ownFocusTarget(event.target);
    const pressStarted = pressed !== null && this.drag.startColumnPress(event, pressed);
    if (pressStarted) {
      return;
    }
    if (this.editing.pointing.takes(event)) {
      return;
    }
    this.rowDrag.onPointerDown(event, cell);
    const owner = this.gestures.current();
    if (!owner) {
      if (isOnFillHandle(event.target, this.host)) {
        this.fill.onPointerDown(event);
      } else {
        this.rangeDrag.onPointerDown(event, cell);
      }
      return;
    }
    // Resize mode places the edge or confirms. After the confirm, which clears it: the click
    // that follows a press that placed something must not sort.
    const placed = owner.onPointerDownElsewhere(event);
    if (placed) {
      this.gate.swallowNext();
    } else {
      this.gate.clear();
    }
  }

  /** Whether the app may undo now: an open field has a value of its own to keep first. */
  private canStep(): boolean {
    return !this.destroyed && this.canUndo() && this.editing.edited() === null;
  }

  /** Tells the app what the user changes. */
  private changeCells(change: WjGridCellsChange<T>): void {
    this.cellErrors.watch(change.changes);
    this.history.note(change);
    this.cellFlash.note(change.changes);
    this.changedRows.note(change.changes);
    this.cellsChange.emit(change);
  }

  /** @internal */
  protected onFocusIn(event: FocusEvent): void {
    if (!this.editing.takesFocusBack(event)) {
      this.editing.onFocusIn(event);
      this.focus.onFocusIn(event);
    }
  }

  /**
   * WebKit fires no `focusin` for a date field (#789, D6). The other engines tell of it twice, and
   * the second time changes nothing. Not a host listener: Angular's cannot capture.
   */
  private listenToDateFields(): void {
    const listeners = new AbortController();
    const onFocus = (event: FocusEvent): void => {
      if (isDateField(event.target)) {
        this.onFocusIn(event);
      }
    };
    this.host.addEventListener('focus', onFocus, { capture: true, signal: listeners.signal });
    this.destroyRef.onDestroy(() => listeners.abort());
  }

  /** @internal */
  protected onFocusOut(event: FocusEvent): void {
    this.editing.onFocusOut(event);
    this.focus.onFocusOut(event);
    this.changedRows.onFocusOut();
  }

  /** @internal */
  protected onMouseDown(event: MouseEvent): void {
    if (this.editing.pointing.onMouseDown(event)) {
      this.gate.swallowNext();
      return;
    }
    this.focus.onMouseDown(event);
    this.editing.onMouseDown(event);
    if (isOnFillHandle(event.target, this.host)) {
      this.fill.onMouseDown(event);
      return;
    }
    const cell = this.ownCell(event.target);
    this.rowMoving.onMouseDown(event, cell);
    this.treeToggle.onMouseDown(event, cell);
    this.rowDetailToggle.onMouseDown(event, cell);
    this.marking.onMouseDown(event, cell);
    this.rowMarks.onMouseDown(event, cell);
    this.selection.onMouseDown(event, cell);
  }

  /**
   * A click on a sortable header sorts (Shift adds a key), when the press started on that same
   * header and not on a part marked `data-wj-grid-no-sort` (a resize handle, a menu glyph). A
   * click with no press before it, as a screen reader sends, sorts too. On a data cell it may
   * select the row (#275).
   *
   * @internal
   */
  protected onClick(event: MouseEvent): void {
    const cell = this.ownCell(event.target);
    const { swallowed, pressed } = this.gate.consume();
    if (swallowed || this.stuckGroups.continuesReveal(event)) {
      return;
    }
    if (this.moving.moveMode) {
      this.moving.onMoveClick(event, cell, pressed);
      return;
    }
    if (this.rowMoving.isActive() && this.rowMoving.onModeClick(event, cell, pressed)) {
      return;
    }
    const isOnToggle =
      this.rowMoving.onClick(event, cell) ||
      this.treeToggle.onClick(event, cell) ||
      this.rowDetailToggle.onClick(event, cell);
    const isOnButtonRow = (): boolean =>
      this.gapRows.onClick(event, cell, pressed) || this.rowGrouping.onClick(event, cell, pressed);
    if (isOnToggle || isOnButtonRow()) {
      return;
    }
    this.selection.onClick(event, cell, pressed);
    if (!cell || !isSortClick(event, cell, pressed)) {
      return;
    }
    const column = this.columnModel.resolved()[Number(cell.dataset['col'])];
    if (column?.source.sortable) {
      this.sorting.sortFromHeader(column.id, event.shiftKey);
    }
  }

  /** Whether a card has a menu of its row (#289, D7). @internal */
  protected hasRowMenu(row: T, section: RowSection): boolean {
    return section === 'data' && this.rowMoving.canMove(row);
  }

  /** @internal */
  protected onDoubleClick(event: MouseEvent): void {
    if (!this.rowMoving.endsWithDoubleClick()) {
      this.editing.onDoubleClick(event);
    }
  }

  private headerCellOf(columnId: string): HTMLElement | null {
    const index = this.columnModel.resolved().findIndex((column) => column.id === columnId);
    return index < 0 ? null : this.cellAt(0, index);
  }

  /** @internal */
  protected isRtl(): boolean {
    return getComputedStyle(this.host).direction === 'rtl';
  }

  /**
   * The focus of the cell at a position. A card keeps the table column of the focus before it
   * (#328, D9); cards without rows keep the header's place, for the table that may come back.
   */
  private activeAt({ row, column }: GridPosition): CellFocus {
    const home = this.homeColumn();
    if (this.layout() === 'cards' && home !== null && lastRow(this.rowModel.counts()) > 0) {
      const previous = untracked(this.focus.active);
      return cardFocusAt(row, this.rowModel.sectionKeys(), previous, home);
    }
    const ids = this.columnModel.resolved().map((resolved) => resolved.id);
    return cellFocusAt(row, column, this.rowModel.sectionKeys(), ids, 'navigation');
  }

  /**
   * The cell of this grid that contains `target`, ignoring the cells of a nested grid.
   *
   * @internal
   */
  protected ownCell(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const cell = target.closest<HTMLElement>('[data-wj-grid-cell]');
    return cell && cell.closest('wj-grid') === this.host ? cell : null;
  }

  /**
   * The cell, group cell, filter cell or detail of this grid that contains `target`. A target in a
   * nested grid is in the detail around that grid (#287, D8), else in none: a grid in a cell keeps its keys. Only focus, keys and the tooltip read filter cells (#273, D14) and details.
   */
  private ownFocusTarget(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) {
      return null;
    }
    const nearest = target.closest<HTMLElement>(FOCUS_CELLS);
    let cell = nearest;
    while (cell && cell.closest('wj-grid') !== this.host) {
      cell = cell.closest('wj-grid')?.parentElement?.closest<HTMLElement>(FOCUS_CELLS) ?? null;
    }
    return cell && (cell === nearest || isDetail(cell)) ? cell : null;
  }

  /** The fragment of `groupId` that spans `originColumnId`, in the current header plan (D9). */
  private groupCellAt(groupId: string, originColumnId: string): HTMLElement | null {
    const key = fragmentKeyOf(
      { kind: 'group', groupId, originColumnId, mode: 'navigation' },
      this.columnModel.headerPlan(),
      this.columnModel.resolved().map((column) => column.id),
    );
    if (key === null) {
      return null;
    }
    return this.ownElement(`[data-wj-grid-group="${CSS.escape(key)}"]`);
  }

  /** Whether the user's changes may reach a cell. */
  private mayWrite(row: T, columnId: string): boolean {
    return !this.isContextRow(row) && !this.columnSpans.coveredIn(row).has(columnId);
  }

  private isFullWidthAt(logicalRow: number): boolean {
    const place = placeOf(logicalRow, this.rowModel.counts());
    const item = place.section === 'data' ? this.rowModel.items()[place.index] : undefined;
    return item !== undefined && this.isFullWidthItem(item);
  }

  /** The cell of a data row at a place of the page. */
  private dataCellAt(place: CellPlace) {
    const column = this.columnModel.resolved()[place.column];
    const row = this.rowWithCellsAt(place.row);
    return column && row !== null ? { column, row, section: 'data' as const } : null;
  }

  /** The row at an index, when it has cells to read and write. */
  private rowWithCellsAt(index: number): T | null {
    const row = this.rowModel.rowAt(index);
    return row !== null && this.fullWidthRows.isFullWidth(row) ? null : row;
  }

  /** The app's row that a logical row shows, a pinned one too, when it has cells. */
  private rowShownAt(logicalRow: number): T | null {
    const place = placeOf(logicalRow, this.rowModel.counts());
    switch (place.section) {
      case 'header':
        return null;
      case 'data':
        return this.rowWithCellsAt(place.index);
      default:
        return this.rowModel.pinnedAt(place.section, place.index);
    }
  }

  /** A card is the one cell of its row, whatever the column; a covered place has that over it. */
  private cellAt(row: number, column: number): HTMLElement | null {
    const isCard = this.layout() === 'cards' && row > 0;
    if (!isCard && this.isFullWidthAt(row)) {
      return this.ownElement(`[data-wj-grid-full-row][data-row="${row}"]`);
    }
    const shownColumn = isCard ? 0 : this.columnSpans.at(row, column).first;
    return this.ownElement(`[data-wj-grid-cell][data-row="${row}"][data-col="${shownColumn}"]`);
  }

  /** What shows a value: its cell, its place in the default card, or the whole card of the app. */
  private valueElement(logicalRow: number, columnId: string): HTMLElement | null {
    const position = this.columnModel.resolved().findIndex(({ id }) => id === columnId);
    if (this.columnSpans.at(logicalRow, position).first !== position) {
      return null;
    }
    const cell = this.cellAt(logicalRow, position);
    if (this.layout() === 'table' || this.cardTemplate()) {
      return cell;
    }
    return cell?.querySelector(`[data-wj-grid-value="${CSS.escape(columnId)}"]`) ?? null;
  }

  private rowsWithValues(): readonly FlashRow<T>[] {
    const pinned = (section: 'top' | 'bottom', rows: readonly PinnedRowEntry<T>[]): FlashRow<T>[] =>
      rows.flatMap(({ item, key, index, logicalRow }) =>
        // Without `rowId` the key is the row itself, so its place tells it.
        isAppRow(item) ? [{ section, key: this.rowId() ? key : index, row: item, logicalRow }] : [],
      );
    return [
      ...pinned('top', this.rowModel.topRows()),
      // Totals do not flash: an edit of the user would make those of its groups do so.
      ...this.rendered().flatMap(({ row, logicalRow }) =>
        isAppRow(row) && !this.fullWidthRows.isFullWidth(row)
          ? [{ section: 'data' as const, key: this.rowKey(row), row, logicalRow }]
          : [],
      ),
      ...pinned('bottom', this.rowModel.bottomRows()),
    ];
  }

  /**
   * How far the data rows are scrolled under the top of the view, or under the group rows that
   * stick there, in px. A pixel more: a row with less than one in view is scrolled past.
   */
  private scrolledPast(): number {
    const past = this.growWithRows()
      ? scrolledSpan(this.host).top - (this.dataTop() ?? 0)
      : this.dataScroll.nextTop();
    return past <= 0 ? 0 : past + 1 + this.stuckGroups.height() * this.rootFontSize();
  }

  private boundsOfRows(): RowBounds {
    const box = this.pointerCells.scrollingBox();
    // Right after the data when that is shorter than the grid, which leaves nothing to stick to.
    const pinned = this.ownElement('.pinned-rows.bottom')?.getBoundingClientRect().top;
    const bottom = Math.min(box.bottom, pinned ?? box.bottom);
    const dataEnd = this.ownElement('.sizer')?.getBoundingClientRect().bottom ?? bottom;
    return { top: box.top, bottom, end: Math.max(dataEnd, bottom - this.host.scrollTop) };
  }

  /** Where a data row is, with its open detail, in rem from the first; `null` when not shown. */
  private placeOfRow(key: unknown): { top: number; height: number } | null {
    const row = this.rowModel.keys().indexOf(key);
    return row < 0
      ? null
      : { top: this.rowLayout.offsetOf(row), height: this.rowLayout.extentOf(row) };
  }

  /** The viewport y the data rows start at, as scrolled now. */
  private dataTop(): number | null {
    return this.ownElement('.sizer')?.getBoundingClientRect().top ?? null;
  }

  private stateCell(): HTMLElement | null {
    return this.ownElement('[data-wj-grid-state]');
  }

  /** The first element of this grid that matches, ignoring those of a nested grid. */
  private ownElement(selector: string): HTMLElement | null {
    const elements = this.host.querySelectorAll<HTMLElement>(selector);
    return Array.from(elements).find((found) => found.closest('wj-grid') === this.host) ?? null;
  }
}

/**
 * A click that may sort: on a header, without Ctrl, Meta or Alt, after a press on that same
 * header or no press at all, and not on a part marked `data-wj-grid-no-sort`.
 */
function isSortClick(event: MouseEvent, cell: HTMLElement, pressed: HTMLElement | null): boolean {
  return (
    cell.dataset['row'] === '0' &&
    !hasCtrlMetaOrAlt(event) &&
    (pressed === null || pressed === cell) &&
    !(event.target as Element).closest('[data-wj-grid-no-sort]')
  );
}
