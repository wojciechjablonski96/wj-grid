import type { WjGridSubscribable } from './wj-grid-remote';

/** One choice of a cell edited from a list. */
export interface WjGridEditorOption {
  /**
   * The value the cell gets: a text, a number, a boolean, a date or `null`, such as an id. Two objects
   * are never the same value, so the option of a cell that holds one is not recognised.
   */
  readonly value: unknown;
  /** Already translated. */
  readonly label: string;
}

/** What a function that gives the options is asked. */
export interface WjGridOptionsRequest {
  /** What the user typed, without the spaces around it; `''` when nothing is typed. */
  readonly search: string;
}

/**
 * Finds the options for what the user typed, usually on a server. They are shown as they come, in
 * their order: a few dozen are enough, the most used ones for `''`. The signal is aborted when the
 * answer is not needed any more.
 */
export type WjGridEditorOptionsLoad = (
  request: WjGridOptionsRequest,
  abortSignal: AbortSignal,
) => PromiseLike<readonly WjGridEditorOption[]> | WjGridSubscribable<readonly WjGridEditorOption[]>;

/**
 * How the cells of a column are edited, in every version of the grid (#797): `Template` is a control
 * of the app, as the framework writes it. An app uses {@link WjGridEditor} in Angular.
 */
export type WjGridEditorBase<Template> =
  | 'largeText'
  | {
      readonly options: readonly WjGridEditorOption[];
      /**
       * Whether the user can type to find an option, for a long list: the cell then opens a field
       * with the options under it. Off by default, which gives the `select` of the browser.
       */
      readonly searchable?: boolean;
    }
  | {
      /**
       * Finds the options while the user types; such a list is always searchable. The cell shows
       * the text of its column, never the label of an option: give the column a `format` when the
       * value is an id.
       */
      readonly options: WjGridEditorOptionsLoad;
      readonly searchable?: never;
    }
  | Template;
