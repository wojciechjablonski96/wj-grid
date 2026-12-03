import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { WjGridColumn } from '../model/wj-grid-column';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';
import type { TooltipCommands } from './tooltip-commands';

/** What `ColumnChooserState` reads of the grid and calls on other owners (ADR-0007). */
export interface ColumnChooserPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    | 'resolved'
    | 'effectiveIds'
    | 'chosenSides'
    | 'order'
    | 'visibility'
    | 'pinning'
    | 'openColumnGroups'
    | 'collapsibleGroups'
    | 'alwaysShown'
    | 'chooserAvailable'
    | 'widthRem'
    | 'headerOf'
    | 'legalPlacements'
    | 'limitGroupHeader'
    | 'orderWith'
    | 'moveGroups'
    | 'groupHeaderOf'
  > &
    Pick<
      ColumnCommands,
      'move' | 'setVisible' | 'setVisibleMany' | 'setGroupOpen' | 'resetColumns'
    >;
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'activateGroup'>;
  /** Late-bound: the header menu is built after the chooser. */
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  cellAt(row: number, column: number): HTMLElement | null;
  /** The element of a group cell: the fragment of `groupId` over `originColumnId`. */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
  headerCellOf(columnId: string): HTMLElement | null;
  isRtl(): boolean;
}
