import type { WjGridNote } from '../../core/model/wj-grid-note';

/** Notes by row key, then by column id. */
export type NoteIndex = ReadonlyMap<unknown, ReadonlyMap<string, WjGridNote>>;

/** The notes that count: of two for one cell the last one, and none with a blank text (#892, D2). */
export function noteIndexOf(notes: readonly WjGridNote[]): NoteIndex {
  const index = new Map<unknown, Map<string, WjGridNote>>();
  for (const note of notes.filter(({ text }) => text.trim() !== '')) {
    const ofRow = index.get(note.rowKey) ?? new Map<string, WjGridNote>();
    index.set(note.rowKey, ofRow.set(note.columnId, note));
  }
  return index;
}

/** A note as one text, the byline as its last line. */
export function wholeTextOf({ text, byline }: WjGridNote): string {
  // From JSON, a note without a byline may have it `null`.
  return `${text.trim()}\n${(byline ?? '').trim()}`.trim();
}

/** A note as part of a sentence: a comma for each line break. */
export function inOneLine(note: string): string {
  const lines = note.split('\n').map((line) => line.trim());
  return lines.filter((line) => line !== '').join(', ');
}
