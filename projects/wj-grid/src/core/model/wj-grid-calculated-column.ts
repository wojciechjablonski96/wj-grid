import type { WjGridAggregateName } from './wj-grid-aggregate';

/** A column that a person calculates from the others. */
export interface WjGridCalculatedColumn {
  /** Made by the grid and never reused: the other fields of the state name the column by it. */
  readonly id: string;
  /** Its name, as the person wrote it. */
  readonly header: string;
  /** With the ids of the columns, such as `[price] * [quantity]`. */
  readonly expression: string;
  /** The total on the rows of the groups. */
  readonly aggregate?: WjGridAggregateName;
}
