import type { WjGridColumnBase } from '../model/wj-grid-column-base';

/** What a column that the grid made knows of its cells, and its `value` does not say (#887, D23). */
export interface CellFacts<T> {
  /** What the row holds, when it is not the value: the text of a formula. */
  readonly stored?: (row: T) => unknown;
  /** Whether the value is blank because of a formula that is wrong. */
  readonly isWrong: (row: T) => boolean;
}

/** Not public, so no column of an app has it; copying a column with `...` keeps it. */
const FACTS = Symbol('facts');

interface ColumnWithFacts<T> {
  readonly [FACTS]?: CellFacts<T>;
}

export function withFacts<T, Column extends WjGridColumnBase<T> = WjGridColumnBase<T>>(
  column: Column & WjGridColumnBase<T>,
  facts: CellFacts<T>,
): Column {
  return { ...column, [FACTS]: facts };
}

export function factsOf<T>(column: WjGridColumnBase<T>): CellFacts<T> | undefined {
  return (column as ColumnWithFacts<T>)[FACTS];
}
