/** What a `wjGridRowGroupLabel` template receives (#285, D5). */
export interface WjGridRowGroupLabelContext<T> {
  /** The value the rows share, as text. */
  readonly $implicit: string;
  /** What the grid would show: the value and how many rows there are. */
  readonly text: string;
  /** The column the rows are grouped by. */
  readonly columnId: string;
  /** How many rows the group has, those of the groups in it too. */
  readonly count: number;
  /** These rows, at least one. With `loadGroups` those that are loaded: maybe none. */
  readonly rows: readonly T[];
}
