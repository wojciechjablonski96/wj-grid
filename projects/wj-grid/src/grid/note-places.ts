import { type DestroyRef, signal, untracked } from '@angular/core';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { CellNotes, NotesPort } from '../core/contracts/notes-port';
import { isControlColumn } from '../core/logic/control-columns';
import type { RowSection } from '../core/logic/row-sections';
import { warnOfSecondNotes } from './dev-warnings';

/** What {@link NotePlaces} reads in the grid. */
export interface NotePlacesInputs<T> {
  readonly destroyRef: Pick<DestroyRef, 'onDestroy'>;
  readonly rowKey: (row: T) => unknown;
}

/**
 * The grid's side of `wj-grid-notes` (#892, D14): which cells can have a note, and the one place
 * for the component that has them. Without it a cell reads one signal.
 */
export class NotePlaces<T> implements NotesPort {
  private readonly bound = signal<CellNotes | null>(null);

  constructor(private readonly inputs: NotePlacesInputs<T>) {}

  bind(notes: CellNotes, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      warnOfSecondNotes();
      return null;
    }
    this.bound.set(notes);
    const forget = this.inputs.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }

  /** The note of a cell; a pinned row may have the key of a data row, and has none (D3). */
  noteOf(column: WjGridResolvedColumn<T>, row: T, section: RowSection): string | null {
    const notes = this.bound();
    if (!notes || section !== 'data' || isControlColumn(column.source)) {
      return null;
    }
    return notes.noteAt(this.inputs.rowKey(row), column.id);
  }
}

/** A note as part of a sentence: a comma for each line break. */
export function noteInOneLine(note: string): string {
  const lines = note.split('\n').map((line) => line.trim());
  return lines.filter((line) => line !== '').join(', ');
}
