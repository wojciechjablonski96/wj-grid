import type { Injector, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';
import type { TooltipCommands } from './tooltip-commands';

/** What `ColumnResizing` reads of the grid and calls on other owners (ADR-0007). */
export interface ResizingPort<T> {
  readonly host: HTMLElement;
  readonly injector: Injector;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater' | 'cancel'>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly rootFontSize: Signal<number>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    'resolved' | 'widths' | 'draft' | 'headerPlan' | 'pinLayout' | 'resizedWidth' | 'solvedWidths'
  > &
    Pick<
      ColumnCommands,
      'resizeMany' | 'resetWidth' | 'resetWidths' | 'resetAllWidths' | 'setDraft' | 'clearDraft'
    >;
  readonly gestures: Pick<GestureCommands, 'busy' | 'endGesture'>;
  readonly gate: { clear(): void; swallowNext(): void };
  readonly cellTooltip: Pick<TooltipCommands, 'tooltipTarget' | 'showTooltip' | 'hideTooltip'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'activateGroup' | 'holds'>;
  /** Late-bound: the header menu is built after resizing. */
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  cellAt(row: number, column: number): HTMLElement | null;
  headerCellOf(columnId: string): HTMLElement | null;
  /** The group cell of the fragment that spans `originColumnId` (#448). */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
  ownCell(target: EventTarget | null): HTMLElement | null;
  /** The cell or group cell of this grid that contains `target`. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  isRtl(): boolean;
}
