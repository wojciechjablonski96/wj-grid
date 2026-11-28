import type {
  ElementRef,
  InputSignal,
  InputSignalWithTransform,
  Injector,
  ModelSignal,
  Signal,
  WritableSignal,
} from '@angular/core';
import type { ActiveCell, GridPosition } from '../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import type { PinLayout } from '../core/logic/pin-layout';
import type { WjGridColumn, WjGridPin } from '../core/model/wj-grid-column';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridSortCommand, WjGridSortDirection } from '../core/model/wj-grid-sort';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import type { CellTooltip } from '../features/tooltip/cell-tooltip';
import type { GridFocus } from '../features/focus/grid-focus';
import type { ColumnResizing } from '../features/resizing/column-resizing';
import type { MoveMode } from '../features/reordering/move-mode';
import type { ColumnDrag } from '../features/reordering/column-drag';
import type { HeaderMenuState } from '../features/header-menu/header-menu-state';
import type { MenuStatus } from '../core/contracts/menu-status';
import type { ClickGate } from './click-gate';
import type { GestureList } from './gestures';
import type { ColumnChooserState } from '../features/column-chooser/column-chooser-state';

/**
 * What the grid's features (resizing, move mode, mouse drag, header menu, column chooser, cell
 * tooltip, announcements) read and call on the grid and on one another. Internal: the component
 * builds it once and hands it to each feature; it is not part of the public API.
 */
export interface GridContext<T> {
  readonly host: HTMLElement;
  readonly injector: Injector;
  readonly intl: WjGridIntl;

  readonly columns: InputSignal<readonly WjGridColumn<T>[]>;
  readonly reorderColumns: InputSignalWithTransform<boolean, unknown>;
  readonly pinColumns: InputSignalWithTransform<boolean, unknown>;
  readonly order: ModelSignal<readonly string[]>;
  readonly visibility: ModelSignal<Readonly<Record<string, boolean>>>;
  readonly widths: ModelSignal<Readonly<Record<string, number>>>;
  readonly pinning: ModelSignal<Readonly<Record<string, WjGridPin>>>;

  readonly resolved: Signal<WjGridResolvedColumn<T>[]>;
  readonly effectiveIds: Signal<readonly string[]>;
  readonly displayOrder: Signal<readonly string[]>;
  readonly chosenSides: Signal<ReadonlyMap<string, WjGridPin>>;
  readonly pinLayout: Signal<PinLayout>;
  readonly alwaysShown: Signal<string>;
  readonly chooserAvailable: Signal<boolean>;
  readonly widthRem: Signal<number>;
  readonly sortState: Signal<Map<string, { direction: WjGridSortDirection; position: number }>>;
  readonly rootFontSize: WritableSignal<number>;
  readonly scrollTop: WritableSignal<number>;
  readonly viewportHeight: WritableSignal<number>;
  // TODO(stage 9): RowModel's, through FocusPort.
  readonly rowKeys: Signal<readonly unknown[]>;
  /** What the body shows: the rows, or the slot of the state that replaces them. */
  readonly state: Signal<'error' | 'rows' | 'loading' | 'empty'>;
  /** The rows in one page, for PageUp and PageDown. */
  readonly pageRows: () => number;
  readonly tooltip: Signal<ElementRef<HTMLElement>>;
  readonly menuElement: Signal<ElementRef | undefined>;

  readonly activeAt: (position: GridPosition) => ActiveCell;
  readonly cellAt: (row: number, col: number) => HTMLElement | null;
  readonly headerCellOf: (columnId: string) => HTMLElement | null;
  readonly headerOf: (columnId: string) => string;
  readonly pinnedWidth: (column: WjGridResolvedColumn<T>) => number;
  readonly ownCell: (target: EventTarget | null) => HTMLElement | null;
  readonly isRtl: () => boolean;
  readonly sortSentence: () => string;
  readonly sortFromMenu: (columnId: string, command: WjGridSortCommand) => void;
  /** Ends the gesture under way: `commit` keeps what it shows, `cancel` drops it silently. */
  readonly endGesture: (how: 'commit' | 'cancel') => void;

  readonly announcer: GridAnnouncer;
  /** Whether the click that ends a press may act. */
  readonly gate: ClickGate;
  /** The gesture owners: which one runs, and the one exit. */
  readonly gestures: GestureList;
  readonly focus: GridFocus<T>;
  readonly cellTooltip: CellTooltip<T>;
  readonly resizing: ColumnResizing<T>;
  readonly moving: MoveMode<T>;
  readonly drag: ColumnDrag<T>;
  readonly menu: HeaderMenuState<T>;
  /** The header menu as the other features see it. */
  readonly menuStatus: MenuStatus;
  readonly chooser: ColumnChooserState<T>;
}
