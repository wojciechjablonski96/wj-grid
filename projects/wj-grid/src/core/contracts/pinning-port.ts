import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';

/** What `ColumnPinning` reads of the grid and calls on other owners (ADR-0007). */
export interface PinningPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly pinColumns: Signal<boolean>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    | 'resolved'
    | 'chosenSides'
    | 'pinLayout'
    | 'pinnedWidth'
    | 'widthRem'
    | 'headerOf'
    | 'moveGroups'
  > &
    Pick<ColumnCommands, 'pin' | 'pinMany'>;
  readonly focus: Pick<FocusCommands, 'activate' | 'activateGroup'>;
  isRtl(): boolean;
}
