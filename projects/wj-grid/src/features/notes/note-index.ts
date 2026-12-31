import type { WjGridNote } from '../../core/model/wj-grid-note';

/** Notes by row key, then by column id, each as one text. */
export type NoteIndex = ReadonlyMap<unknown, ReadonlyMap<string, string>>;

/** The notes that count: of two for one cell the last one, and none with a blank text (#892, D2). */
export function noteIndexOf(notes: readonly WjGridNote[]): NoteIndex {
  const index = new Map<unknown, Map<string, string>>();
  for (const note of notes.filter(({ text }) => text.trim() !== '')) {
    const ofRow = index.get(note.rowKey) ?? new Map<string, string>();
    index.set(note.rowKey, ofRow.set(note.columnId, wholeTextOf(note)));
  }
  return index;
}

/** The text, and the byline as its last line. */
function wholeTextOf({ text, byline }: WjGridNote): string {
  // From JSON, a note without a byline may have it `null`.
  return `${text.trim()}\n${(byline ?? '').trim()}`.trim();
}
