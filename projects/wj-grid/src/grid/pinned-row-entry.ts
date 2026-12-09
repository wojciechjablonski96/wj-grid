/** A pinned row as the template renders it (#270, § 4). */
export interface PinnedRowEntry<T> {
  readonly item: T;
  /** Its `rowId`, else the item itself. */
  readonly key: unknown;
  /** Its index in its own section, from 0: what `rowClass` receives. */
  readonly index: number;
  /** Its logical row: 0 is the header, then the top rows, the data rows and the bottom rows. */
  readonly logicalRow: number;
}
