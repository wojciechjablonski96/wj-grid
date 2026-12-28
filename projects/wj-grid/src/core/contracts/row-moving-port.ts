import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridLayout } from '../model/wj-grid-layout';
import type { WjGridRowsMove } from '../model/wj-grid-rows-move';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { RowGiveCommands } from './row-give-commands';
import type { MovableRowsPort } from './movable-rows-port';
import type { MovableTreePort } from './movable-tree-port';
import type { TooltipCommands } from './tooltip-commands';

/** What `RowMoving` reads of the grid and calls on other owners (ADR-0007, #289). */
export interface RowMovingPort<T> extends MovableRowsPort<T>, MovableTreePort<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater' | 'cancel'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'holds'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly layout: Signal<WjGridLayout>;
  /** The `moveRows` input. */
  readonly moveRows: Signal<boolean | ((row: T) => boolean)>;
  /** Whether there are handles: `moveRows` or `rowExchange` is on, and rows can be told apart. */
  readonly isOffered: Signal<boolean>;
  /** A sort says where each row is. */
  readonly isSorted: Signal<boolean>;
  /** The place of the shown column with the handles; -1 without one. */
  readonly handleColumn: Signal<number>;
  readonly counts: Signal<RowCounts>;
  /** The app's rows, also those a filter hides or another page has. */
  readonly rows: Signal<readonly T[]>;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
  /** The app's row at a place of the page; `null` for a group row, or for none. */
  rowAt(index: number): T | null;
  /** Whether a row is one cell (#288), which has no handle. */
  isFullWidth(row: T): boolean;
  isSelected(key: unknown): boolean;
  /** The number of rows on the pages before this one. */
  rowsBefore(): number;
  /** The number of rows on all pages; `null` when a server does not tell it. */
  rowTotal(): number | null;
  /** What names a row. */
  nameOf(row: T): string;
  /** The logical row a page away from another. */
  pageTarget(row: number, direction: 1 | -1): number;
  /** Where a row starts, and how tall it is with its detail, in rem. */
  offsetOf(index: number): number;
  extentOf(index: number): number;
  cellAt(row: number, column: number): HTMLElement | null;
  /** Opens the menu of a cell, for the commands of its row. */
  openMenu(cell: HTMLElement): void;
  /** The other grids that take rows. */
  readonly exchange: RowGiveCommands<T>;
  /** Tells the app. */
  emit(move: WjGridRowsMove<T>): void;
}
