/** A place that can have a note: a cell of a data row (#892). */
export interface WjGridNotePlace {
  /** The `rowId` of the row; without `rowId`, the row object. */
  readonly rowKey: unknown;
  /** The `id` of the column. */
  readonly columnId: string;
}

/** A text about one cell, which `wj-grid-notes` shows. It is no part of the value. */
export interface WjGridNote extends WjGridNotePlace {
  /** Plain text; its line breaks are kept. A blank one is no note. */
  readonly text: string;
  /** A line under the text, such as who wrote it and when, in the words of the app. */
  readonly byline?: string;
}
