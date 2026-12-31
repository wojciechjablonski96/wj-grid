import type { TotalRow } from '../core/logic/total-row';

/** A pinned row: one of the app, or the last one of a pivot (#888, D12). */
export type PinnedItem<T> = T | TotalRow<T>;

/** A pinned row as the template renders it (#270, § 4). */
export interface PinnedRowEntry<T> {
  readonly item: PinnedItem<T>;
  /** Its `rowId`, else the item itself; that of the last row of a pivot is its own. */
  readonly key: unknown;
  /** Its index in its own section, from 0: what `rowClass` receives. */
  readonly index: number;
  /** Its logical row: 0 is the header, then the top rows, the data rows and the bottom rows. */
  readonly logicalRow: number;
}
