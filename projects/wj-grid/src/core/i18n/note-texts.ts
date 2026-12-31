import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the notes on cells (#892), spread into the sets of wj-grid-texts.ts. */

type NoteTexts = Pick<WjGridTexts, 'cellNote' | 'cellHasNote'>;

export const EN_NOTE_TEXTS: NoteTexts = {
  cellNote: (note) => `Note: ${note}`,
  cellHasNote: 'Has a note',
};

export const IT_NOTE_TEXTS: NoteTexts = {
  cellNote: (note) => `Nota: ${note}`,
  cellHasNote: 'Ha una nota',
};
