import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the notes on cells (#892), spread into the sets of wj-grid-texts.ts. */

type NoteTexts = Pick<
  WjGridTexts,
  | 'cellNote'
  | 'cellHasNote'
  | 'addNote'
  | 'editNote'
  | 'showNote'
  | 'deleteNote'
  | 'noteKey'
  | 'noteLabel'
  | 'noteSave'
  | 'noteClose'
  | 'noteNotSaved'
  | 'noteSent'
>;

export const EN_NOTE_TEXTS: NoteTexts = {
  cellNote: (note) => `Note: ${note}`,
  cellHasNote: 'Has a note',
  addNote: 'Add note',
  editNote: 'Edit note',
  showNote: 'Show note',
  deleteNote: 'Delete note',
  noteKey: 'Shift+F2',
  noteLabel: 'Note',
  noteSave: 'Save',
  noteClose: 'Close',
  noteNotSaved: 'The note is not saved. Press Escape again to discard it.',
  noteSent: 'Note sent',
};

export const IT_NOTE_TEXTS: NoteTexts = {
  cellNote: (note) => `Nota: ${note}`,
  cellHasNote: 'Ha una nota',
  addNote: 'Aggiungi nota',
  editNote: 'Modifica nota',
  showNote: 'Mostra nota',
  deleteNote: 'Elimina nota',
  noteKey: 'Maiusc+F2',
  noteLabel: 'Nota',
  noteSave: 'Salva',
  noteClose: 'Chiudi',
  noteNotSaved: 'La nota non è salvata. Premi di nuovo Esc per scartarla.',
  noteSent: 'Nota inviata',
};
