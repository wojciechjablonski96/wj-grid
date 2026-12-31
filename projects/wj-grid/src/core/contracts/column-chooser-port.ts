import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';
import type { TooltipCommands } from './tooltip-commands';

/** What `ColumnChooserState` reads of the grid and calls on other owners (ADR-0007). */
export interface ColumnChooserPort<T> {
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** Cards show the columns `hideBelow` hides, and have no header to go back to (#328). */
  readonly layout: Signal<WjGridLayout>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    | 'resolved'
    | 'effectiveIds'
    | 'chosenSides'
    | 'order'
    | 'visibility'
    | 'pinning'
    | 'openColumnGroups'
    | 'hidingGroups'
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
      'move' | 'setVisible' | 'setVisibleMany' | 'setGroupsOpen' | 'resetColumns'
    >;
  /** The user moves columns (`reorderColumns`); else no row can. */
  readonly canMove: Signal<boolean>;
  /** The filters that take effect in words, by column id (#273). */
  readonly filterWords: Signal<ReadonlyMap<string, string>>;
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly focus: Pick<
    FocusCommands,
    'activate' | 'activateFilter' | 'activateGroup' | 'focusTarget'
  >;
  /** Late-bound: the header menu is built after the chooser. */
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  /** The element of a group cell: the fragment of `groupId` over `originColumnId`. */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
  headerCellOf(columnId: string): HTMLElement | null;
  filterCellOf(columnId: string): HTMLElement | null;
  isRtl(): boolean;
}
