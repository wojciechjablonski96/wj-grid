/** One choice of a cell edited from a list. */
export interface WjGridEditorOption {
  /** The value the cell gets. */
  readonly value: unknown;
  /** Already translated. */
  readonly label: string;
}

/**
 * How the cells of a column are edited, in every version of the grid (#797): `Template` is a control
 * of the app, as the framework writes it. An app uses {@link WjGridEditor} in Angular.
 */
export type WjGridEditorBase<Template> =
  'largeText' | { readonly options: readonly WjGridEditorOption[] } | Template;
