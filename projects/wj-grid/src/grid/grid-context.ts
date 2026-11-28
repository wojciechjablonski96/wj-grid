import type {
  ElementRef,
  InputSignal,
  InputSignalWithTransform,
  Injector,
  Signal,
  WritableSignal,
} from '@angular/core';
import type { ActiveCell, GridPosition } from '../core/logic/grid-navigation';
import type { WjGridColumn } from '../core/model/wj-grid-column';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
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
import type { GridSorting } from '../features/sorting/grid-sorting';
import type { ColumnModel } from './column-model';
import type { RowModel } from './row-model';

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

  /** The columns as shown, and the commands that change the four column models. */
  readonly columnModel: ColumnModel<T>;
  /** The rows as shown, and the sort state. */
  readonly rowModel: RowModel<T>;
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
  readonly ownCell: (target: EventTarget | null) => HTMLElement | null;
  readonly isRtl: () => boolean;
  /** Ends the gesture under way: `commit` keeps what it shows, `cancel` drops it silently. */
  readonly endGesture: (how: 'commit' | 'cancel') => void;

  readonly announcer: GridAnnouncer;
  /** Whether the click that ends a press may act. */
  readonly gate: ClickGate;
  /** The gesture owners: which one runs, and the one exit. */
  readonly gestures: GestureList;
  readonly focus: GridFocus<T>;
  readonly sorting: GridSorting<T>;
  readonly cellTooltip: CellTooltip<T>;
  readonly resizing: ColumnResizing<T>;
  readonly moving: MoveMode<T>;
  readonly drag: ColumnDrag<T>;
  readonly menu: HeaderMenuState<T>;
  /** The header menu as the other features see it. */
  readonly menuStatus: MenuStatus;
  readonly chooser: ColumnChooserState<T>;
}
