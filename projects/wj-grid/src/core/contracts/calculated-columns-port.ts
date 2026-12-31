import type { Signal } from '@angular/core';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridCalculatedColumn } from '../model/wj-grid-calculated-column';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { MenuContributor } from './menu-contributor';

/** What `wj-grid-calculated-columns` gives the grid (#886, D18). */
export interface CalculatedColumns extends Pick<
  MenuContributor<unknown>,
  'offersItems' | 'menuItems' | 'runMenuItem'
> {
  /** The columns it made, in the order of the list. */
  readonly columns: Signal<readonly WjGridColumn<unknown>[]>;
  /** Its dialog is open. */
  isOpen(): boolean;
}

/**
 * What a grid gives `wj-grid-calculated-columns` next to it (#886, D18). The columns are made from
 * `appColumns`, `list`, `isRemote` and `intl` alone: they are among those of the grid, so what comes
 * from all the columns, such as `alwaysShown`, would be a circle.
 */
export interface CalculatedColumnsPort {
  /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
  bind(calculated: CalculatedColumns, onGone: () => void): (() => void) | null;
  /** The columns of the app. */
  readonly appColumns: Signal<readonly WjGridColumn<unknown>[]>;
  /** The list, cleaned. */
  readonly list: Signal<readonly WjGridCalculatedColumn[]>;
  readonly isRemote: Signal<boolean>;
  /** A row that the app pinned: nothing is calculated for it. */
  isPinnedRow(row: unknown): boolean;
  readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
  /** Writes the list for the user, with a `stateChange`. */
  write(list: readonly WjGridCalculatedColumn[]): void;
  /** Runs what opens a dialog, after what the user is doing; `false` with a dialog open. */
  act(run: () => void): boolean;
  /** The first data row in view; `null` without rows. */
  firstRow(): unknown;
  /** The ids of the columns shown, in their order. */
  readonly shown: Signal<readonly string[]>;
  readonly alwaysShown: Signal<string | undefined>;
  /** Focus on the header of a column once it is drawn, or on the active cell when it has none. */
  focusHeader(columnId: string): void;
  /** Focus on the active cell, for a dialog whose opener is gone. */
  focusCell(): void;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
}
