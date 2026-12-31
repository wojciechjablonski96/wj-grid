import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { ActiveCell } from '../logic/grid-navigation';
import type { WjGridColumnGroup } from '../angular/wj-grid-column-group';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { GestureCommands } from './gesture-commands';

/** What `GroupCollapsing` reads of the grid and calls on other owners (ADR-0007, #264). */
export interface CollapsingPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]>;
  readonly columnModel: Pick<ColumnReads<T>, 'collapsibleGroups' | 'moveGroups' | 'resolved'> &
    Pick<ColumnCommands, 'setGroupOpen'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly focus: { readonly active: Signal<ActiveCell | null> };
}
