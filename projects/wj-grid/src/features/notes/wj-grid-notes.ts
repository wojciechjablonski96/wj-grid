import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  input,
  isDevMode,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { CellNotes, NotesPort } from '../../core/contracts/notes-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { CellPlace } from '../../core/logic/cell-range';
import type { WjGridNote, WjGridNoteChange, WjGridNotePlace } from '../../core/model/wj-grid-note';
import { gridPortsOf } from '../../core/services/grid-ports';
import { isNoteKey, nameOf, placeOf, placeOfMenu } from './note-cells';
import { inOneLine, noteIndexOf, wholeTextOf } from './note-index';
import { type OpenNote, WjGridNoteDialog } from './wj-grid-note-dialog';

const DELETE = 'delete-note';

/** An open note, with the grid it is of. */
interface OpenNoteOfGrid extends OpenNote {
  readonly port: NotesPort;
}

/**
 * Shows notes on the cells of a `wj-grid`, and lets people write them (#892). A sibling of the grid, bound with a template
 * reference:
 *
 * ```html
 * <wj-grid #grid [rows]="orders()" [columns]="columns" [rowId]="rowId" />
 * <wj-grid-notes [for]="grid" [notes]="notes()" />
 * ```
 *
 * A cell with a note has a mark at its corner, and its tooltip shows the note; the default card
 * writes it under the value. Shift+F2, or the menu of the cell, opens it to be read or, with
 * `editable`, written: `noteChange` gives the change, and the app puts it in `notes`. Only cells of data rows have notes, in the columns of the app. One for
 * each grid: a second one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-notes',
  templateUrl: './wj-grid-notes.html',
  styleUrl: './wj-grid-notes.scss',
  imports: [WjGridNoteDialog],
  // For the marks, which the grid draws.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridNotes implements OnChanges, OnDestroy {
  /** The grid whose cells have the notes: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /**
   * The notes, in any order. One for a row or a column that is not in the grid is left out, and of
   * two for one cell the last one counts.
   */
  readonly notes = input.required<readonly WjGridNote[]>();
  /**
   * Lets people add, change and delete notes: all of them, or those of the cells the function says.
   * It is apart from the `editable` of a column, which is about the value.
   */
  readonly editable = input<
    boolean | ((place: WjGridNotePlace) => boolean),
    boolean | string | ((place: WjGridNotePlace) => boolean)
  >(false, {
    transform: (value) => (typeof value === 'function' ? value : booleanAttribute(value)),
  });

  /** A note the user wrote or deleted. The grid shows it when it is in `notes`. */
  readonly noteChange = output<WjGridNoteChange>();

  private readonly index = computed(() => noteIndexOf(this.notes()));
  /** What the grid asks. */
  private readonly cellNotes: CellNotes = {
    noteAt: (rowKey, columnId) => {
      const note = this.noteOf({ rowKey, columnId });
      return note && wholeTextOf(note);
    },
    inOneLine,
    menuItems: (subject) => this.menuItems(subject),
    runMenuItem: (id, cell) => this.runMenuItem(id, cell),
    onKey: (event) => this.onKey(event),
    isOpen: () => this.opened().length > 0,
  };
  /** The note in the dialog, or none. @internal */
  protected readonly opened = signal<readonly OpenNoteOfGrid[]>([]);
  /** The text of the note when the menu of its cell opened. */
  private textInMenu: string | null = null;
  private port: NotesPort | null = null;
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** Takes the notes out of the grid. */
  ngOnDestroy(): void {
    this.leave();
  }

  /**
   * Opens the note of a cell, as Shift+F2 does: for a button in the template of a card, or in a list
   * of notes. The row may be filtered out or on another page, and the column hidden. `false` when
   * nothing opens: there is no such cell, or it has no note and cannot have one.
   */
  open(place: WjGridNotePlace): boolean {
    return untracked(() => {
      const port = this.port;
      const name = port && nameOf(port, place);
      if (port === null || name === null || this.opened().length > 0) {
        return false;
      }
      const note = this.noteOf(place);
      const canEdit = this.canEdit(place);
      if (!note && !canEdit) {
        return false;
      }
      const { rowKey, columnId } = place;
      const text = note?.text ?? null;
      const byline = note?.byline?.trim() ?? '';
      this.opened.set([{ port, place: { rowKey, columnId }, name, text, byline, canEdit }]);
      return true;
    });
  }

  /** @internal */
  protected onSaved(note: OpenNoteOfGrid, text: string | null): void {
    this.drop(note);
    this.send({ ...note.place, text, previous: note.text });
  }

  /** The dialog of `note` ended; the app may have opened another by now. @internal */
  protected drop(note: OpenNoteOfGrid): void {
    this.opened.update((opened) => opened.filter((other) => other !== note));
  }

  private onKey(event: KeyboardEvent): KeyOutcome {
    const port = this.port;
    const place = port && isNoteKey(event) ? placeOf(port, port.activeCell()) : null;
    if (!place || !this.open(place)) {
      return 'pass';
    }
    event.preventDefault();
    return 'stop';
  }

  private menuItems(subject: CellMenuSubject): readonly MenuItem[] {
    const port = this.port;
    const place = port && placeOfMenu(port, subject);
    return place ? this.itemsFor(place, port.intl.texts()) : [];
  }

  private itemsFor(place: WjGridNotePlace, texts: WjGridTexts): readonly MenuItem[] {
    const note = this.noteOf(place);
    const canEdit = this.canEdit(place);
    this.textInMenu = note?.text ?? null;
    if (!note && !canEdit) {
      return [];
    }
    const item = { kind: 'command', group: 'cells' } as const;
    const open = { ...item, id: 'open-note', icon: 'note', hint: texts.noteKey } as const;
    if (!note) {
      return [{ ...open, label: texts.addNote }];
    }
    return canEdit
      ? [
          { ...open, label: texts.editNote },
          { ...item, id: DELETE, icon: 'close', label: texts.deleteNote },
        ]
      : [{ ...open, label: texts.showNote }];
  }

  private runMenuItem(id: string, cell: CellPlace): void {
    const port = this.port;
    const place = port && placeOf(port, port.cellAt(cell));
    if (!place) {
      return;
    }
    if (id === DELETE) {
      this.send({ ...place, text: null, previous: this.textInMenu });
    } else {
      this.open(place);
    }
  }

  private send(change: WjGridNoteChange): void {
    const port = this.port;
    this.noteChange.emit(change);
    port?.announcer.announceLater(() => port.intl.texts().noteSent);
  }

  private noteOf({ rowKey, columnId }: WjGridNotePlace): WjGridNote | null {
    return this.index().get(rowKey)?.get(columnId) ?? null;
  }

  private canEdit(place: WjGridNotePlace): boolean {
    const editable = this.editable();
    return typeof editable === 'function' ? editable(place) : editable;
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.notes;
    if (port) {
      this.unbind = port.bind(this.cellNotes, () => this.leave());
      this.port = this.unbind && port;
    } else if (isDevMode()) {
      console.warn('wj-grid-notes: `for` is not a wj-grid; bind it with a template reference.');
    }
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.port = null;
    this.opened.set([]);
  }
}
