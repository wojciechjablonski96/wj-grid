import { type DestroyRef, computed, signal, untracked } from '@angular/core';
import type { CellMenuCommands, CellMenuSubject } from '../core/contracts/cell-menu-commands';
import type { KeyHandler, KeyOutcome } from '../core/contracts/key-handler';
import type { MenuItem } from '../core/contracts/menu-contributor';
import type { CellNotes, NoteCell, NotesPort } from '../core/contracts/notes-port';
import type { CellPlace } from '../core/logic/cell-range';
import { isControlColumn } from '../core/logic/control-columns';
import { warnOfSecondNotes } from './dev-warnings';

/**
 * The grid's side of `wj-grid-notes` (#892, D14): the one place for it, and what the grid asks it.
 * What the menu, the key and the dialog do is in the component, which most grids do not have.
 */
export class NotePlaces implements CellMenuCommands, KeyHandler {
  private readonly bound = signal<CellNotes | null>(null);
  /** The component is there. */
  readonly isOn = computed(() => this.bound() !== null);
  /** What the component gets. */
  readonly port: NotesPort;

  constructor(
    private readonly destroyRef: Pick<DestroyRef, 'onDestroy'>,
    grid: Omit<NotesPort, 'bind'>,
  ) {
    this.port = { ...grid, bind: (notes, onGone) => this.bind(notes, onGone) };
  }

  /** The note of a cell. A pinned row may have the key of a data row, and has no notes (D3). */
  noteOf(column: NoteCell['column'], row: unknown, section: NoteCell['section']): string | null {
    const notes = this.bound();
    return notes && section === 'data' && !isControlColumn(column.source)
      ? notes.noteAt(this.port.rowKey(row), column.id)
      : null;
  }

  menuItems(subject: CellMenuSubject): readonly MenuItem[] {
    return this.bound()?.menuItems(subject) ?? [];
  }

  runMenuItem(id: string, cell: CellPlace): void {
    this.bound()?.runMenuItem(id, cell);
  }

  onKey(event: KeyboardEvent): KeyOutcome {
    return this.bound()?.onKey(event) ?? 'pass';
  }

  /** The user is in the dialog of a note. */
  isOpen(): boolean {
    return this.bound()?.isOpen() ?? false;
  }

  private bind(notes: CellNotes, onGone: () => void): (() => void) | null {
    if (untracked(this.bound)) {
      warnOfSecondNotes();
      return null;
    }
    this.bound.set(notes);
    const forget = this.destroyRef.onDestroy(onGone);
    return () => {
      forget();
      this.bound.set(null);
    };
  }
}

/** A note as part of a sentence: a comma for each line break. */
export function noteInOneLine(note: string): string {
  const lines = note.split('\n').map((line) => line.trim());
  return lines.filter((line) => line !== '').join(', ');
}
