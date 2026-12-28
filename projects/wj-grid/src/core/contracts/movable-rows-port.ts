import type { Signal } from '@angular/core';
import type { DataItem, GroupRow } from '../logic/group-rows';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';

/** What `MovableRows` reads of the grid (ADR-0007, #289). */
export interface MovableRowsPort<T> {
  /** The displayed rows of the page, those of groups with them. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly groups: {
    /** The columns the rows are grouped by, the outermost first. */
    readonly columns: Signal<readonly WjGridResolvedColumn<T>[]>;
    isOpen(group: GroupRow<T>): boolean;
    /** The innermost group of a row; `null` without groups. */
    groupOfRow(key: unknown): GroupRow<T> | null;
    labelOf(group: GroupRow<T>): string;
  };
  rowKey(row: T): unknown;
  /** Whether the user's changes may reach a cell. */
  mayWrite(row: T, columnId: string): boolean;
}
