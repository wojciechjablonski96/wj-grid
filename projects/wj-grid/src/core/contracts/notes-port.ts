import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { CellPlace } from '../logic/cell-range';
import type { ControlFlags } from '../logic/control-columns';
import type { ResolvedColumn } from '../logic/resolve-column';
import type { RowSection } from '../logic/row-sections';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { CellMenuCommands } from './cell-menu-commands';
import type { KeyOutcome } from './key-handler';

/** What `wj-grid-notes` gives the grid, which passes it on (#892, D14). */
export interface CellNotes extends CellMenuCommands {
  /** The note as one text, the byline as its last line; `null` without one. It reads signals. */
  noteAt(rowKey: unknown, columnId: string): string | null;
  /** A note as part of a sentence: a comma for each line break. */
  inOneLine(note: string): string;
  /** Shift+F2 on a cell (D7). */
  onKey(event: KeyboardEvent): KeyOutcome;
  /** A note is open in its dialog, which is part of the grid for the focus. It reads signals. */
  isOpen(): boolean;
}

/** A column, as far as notes are concerned. */
export interface NoteColumn extends Pick<
  ResolvedColumn<unknown>,
  'id' | 'header' | 'rowHeader' | 'text'
> {
  readonly source: ControlFlags;
}

/** A cell of a row. */
export interface NoteCell {
  readonly column: NoteColumn;
  readonly row: unknown;
  readonly section: RowSection;
}

/**
 * What a grid gives `wj-grid-notes` next to it (#892, D14): its columns and rows as they are. What
 * they mean for a note is the component's, so that a grid without it does not carry that.
 */
export interface NotesPort {
  /**
   * Takes the one place there is, until the function it returns is called; `null` when it is taken.
   * `onGone` runs when the grid is destroyed before that.
   */
  bind(notes: CellNotes, onGone: () => void): (() => void) | null;
  /** The columns, hidden ones too. */
  readonly allColumns: Signal<readonly NoteColumn[]>;
  /** Every row that was given or loaded, wherever it is. */
  readonly rows: Signal<readonly unknown[]>;
  rowKey(row: unknown): unknown;
  /** Whether the app draws the row whole, without cells. */
  isFullWidth(row: unknown): boolean;
  /** The cell at a place of the page; `null` where there is none, or one of no row. */
  cellAt(place: CellPlace): NoteCell | null;
  /** The active cell, when it is one of a row; `null` in cards, which show no active cell (D9). */
  activeCell(): NoteCell | null;
  /** Gives the focus to the active cell, or to what stands for it. */
  focusCell(): void;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
}
