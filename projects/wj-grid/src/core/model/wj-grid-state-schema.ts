import type { WjGridFilterValue } from './wj-grid-column-base';
import type { WjGridState } from './wj-grid-state';

/** What the answer of a language model can change (#894). */
export type WjGridStatePart = 'sort' | 'filters' | 'groupBy' | 'shownColumns';

/** Options of `wjGridStateSchema`. */
export interface WjGridStateSchemaOptions {
  /** What the model may change; by default all that the columns allow. */
  readonly parts?: readonly WjGridStatePart[];
  /** Ids of columns that the model must not know. */
  readonly without?: readonly string[];
  /**
   * The values of a column that the model may know, by column id. They go into the schema, and
   * with it to the service of the model.
   */
  readonly values?: Readonly<Record<string, readonly WjGridFilterValue[]>>;
  /** What else the model should know of a column, such as its unit, by column id. */
  readonly hints?: Readonly<Record<string, string>>;
  /** The most sort keys, for a server that takes few. */
  readonly maxSortKeys?: number;
}

/** What `read` makes of an answer: all of it, or nothing and why (#894, D7). */
export type WjGridStateAnswer =
  | {
      /** The state to give to `setState`. */
      readonly state: WjGridState;
      /** What is different from the state before, in words; empty when nothing is. */
      readonly changes: readonly string[];
      /** The filters that stay beside those of the answer, in words. */
      readonly kept: readonly string[];
      /** What the model says it could not do, or `null`. It is text from a model. */
      readonly cannot: string | null;
      /** Only an answer that is refused has problems. */
      readonly problems?: never;
    }
  | {
      /** What is wrong, in English, for the developer or for a second try of the model. */
      readonly problems: readonly string[];
      /** Nothing of a refused answer is applied. */
      readonly state?: never;
      /** Only an answer that is taken has changes. */
      readonly changes?: never;
      /** Only an answer that is taken has them. */
      readonly kept?: never;
      /** Only an answer that is taken has it. */
      readonly cannot?: never;
    };

/** What stands between a grid and a language model of the app (#894). */
export interface WjGridStateSchema {
  /** The JSON schema of an answer, for a service that makes a model answer in one. */
  readonly jsonSchema: Readonly<Record<string, unknown>>;
  /** Reads an answer, parsed or as text, given the state that the grid has now. */
  read(answer: unknown, state: WjGridState): WjGridStateAnswer;
  /** A state in the shape of an answer, for the prompt; what cannot be said is left out. */
  write(state: WjGridState): Readonly<Record<string, unknown>>;
}
