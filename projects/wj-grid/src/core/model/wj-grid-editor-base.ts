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
  | Template;
