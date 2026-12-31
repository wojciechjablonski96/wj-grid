/** What `wj-grid-notes` gives the grid. The grid asks for the cells that can have a note only. */
export interface CellNotes {
  /** The note as one text, the byline as its last line; `null` without one. It reads signals. */
  noteAt(rowKey: unknown, columnId: string): string | null;
}

/** What a grid gives `wj-grid-notes` next to it (#892, D14). */
export interface NotesPort {
  /**
   * Takes the one place there is, until the function it returns is called; `null` when it is taken.
   * `onGone` runs when the grid is destroyed before that.
   */
  bind(notes: CellNotes, onGone: () => void): (() => void) | null;
}
