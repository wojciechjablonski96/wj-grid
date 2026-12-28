import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { TooltipCommands } from './tooltip-commands';

/** The moments a move speaks of its unit: started, after a step, moved, cancelled (#447). */
export type UnitTextKind = 'started' | 'position' | 'moved' | 'cancelled';

/** What `MoveMode` reads of the grid and calls on other owners (ADR-0007). */
export interface MoveModePort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater' | 'cancel'>;
  readonly reorderColumns: Signal<boolean>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    | 'resolved'
    | 'effectiveIds'
    | 'displayOrder'
    | 'chosenSides'
    | 'preview'
    | 'headerOf'
    | 'groupHeaderOf'
    | 'moveGroups'
    | 'movingIds'
    | 'shownIdsOf'
    | 'legalPlacements'
    | 'limitGroupHeader'
  > &
    Pick<ColumnCommands, 'move' | 'previewMove' | 'clearPreview'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly focus: Pick<FocusCommands, 'activate'>;
  ownCell(target: EventTarget | null): HTMLElement | null;
  headerCellOf(columnId: string): HTMLElement | null;
  isRtl(): boolean;
}
