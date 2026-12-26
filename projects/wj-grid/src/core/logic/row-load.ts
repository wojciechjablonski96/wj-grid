/**
 * What came of loading the rows under one (#286, D6): under way; done, so that the row stays open;
 * failed; or done without a row.
 */
export type LoadPhase = 'loading' | 'loaded' | 'failed' | 'empty';

export interface RowLoad<T> {
  readonly phase: LoadPhase;
  /** The row as it was: a changed one may have rows again. */
  readonly row: T;
}
