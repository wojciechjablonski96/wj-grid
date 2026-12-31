import type { Signal } from '@angular/core';
import type { WjGridRowEditEnd } from '../model/wj-grid-row-edit-end';
import type { FocusCommands } from './focus-commands';

/** What `RowEditing` reads of the grid and calls on other owners (ADR-0007). */
export interface RowEditingPort<T> {
  readonly host: HTMLElement;
  /** The `rowEditing` input. */
  readonly isOn: Signal<boolean>;
  readonly focus: Pick<FocusCommands, 'active' | 'holds'>;
  /** The app's control is open, maybe with a panel drawn elsewhere, or the dialog of a note. */
  staysOpen(): boolean;
  /** Every row of the app, those not shown now too. */
  readonly rows: Signal<readonly T[]>;
  rowKey(row: T): unknown;
  /** Tells the app that the user is done with a row. */
  emit(end: WjGridRowEditEnd<T>): void;
}
