import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';

/** The details of the rows, as `RowDetailToggle` reads them. */
export interface RowDetailReads<T> {
  readonly isOn: Signal<boolean>;
  hasDetail(row: T): boolean;
  isOpen(row: T): boolean;
}

/** What `RowDetailToggle` reads of the grid and calls (ADR-0007, #287); its model is an argument. */
export interface RowDetailPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly focus: Pick<FocusCommands, 'active'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly layout: Signal<WjGridLayout>;
  readonly details: RowDetailReads<T>;
  /** The place of the shown column with the toggles; -1 without one. */
  readonly labelColumn: Signal<number>;
  readonly counts: Signal<RowCounts>;
  /** The app's row at an index of the data rows; `null` for the row of a group. */
  rowAt(index: number): T | null;
  rowKey(row: T): unknown;
  /** What names a row. */
  nameOf(row: T): string;
  /** Scrolls the detail the user opened into view, once it has its height. */
  reveal(key: unknown): void;
}
