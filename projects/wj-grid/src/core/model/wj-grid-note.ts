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

/** What the user did to the note of a cell; the app writes it in its `notes`. */
export interface WjGridNoteChange extends WjGridNotePlace {
  /** The new text; `null` when the note is deleted. */
  readonly text: string | null;
  /**
   * The text as the app gave it when the dialog or the menu opened, `null` without a note. If the
   * app has another one now, someone else wrote.
   */
  readonly previous: string | null;
}
