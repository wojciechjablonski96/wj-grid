import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  computed,
  input,
  isDevMode,
} from '@angular/core';
import type { CellNotes } from '../../core/contracts/notes-port';
import type { WjGridNote } from '../../core/model/wj-grid-note';
import { gridPortsOf } from '../../core/services/grid-ports';
import { noteIndexOf } from './note-index';

/**
 * Shows notes on the cells of a `wj-grid` (#892). A sibling of the grid, bound with a template
 * reference:
 *
 * ```html
 * <wj-grid #grid [rows]="orders()" [columns]="columns" [rowId]="rowId" />
 * <wj-grid-notes [for]="grid" [notes]="notes()" />
 * ```
 *
 * A cell with a note has a mark at its corner, and its tooltip shows the note; the default card
 * writes it under the value. Only cells of data rows have notes, in the columns of the app. One for
 * each grid: a second one is refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-notes',
  templateUrl: './wj-grid-notes.html',
  styleUrl: './wj-grid-notes.scss',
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

  private readonly index = computed(() => noteIndexOf(this.notes()));
  /** What the grid asks. */
  private readonly cellNotes: CellNotes = {
    noteAt: (rowKey, columnId) => this.index().get(rowKey)?.get(columnId) ?? null,
  };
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

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.notes;
    if (port) {
      this.unbind = port.bind(this.cellNotes, () => this.leave());
    } else if (isDevMode()) {
      console.warn('wj-grid-notes: `for` is not a wj-grid; bind it with a template reference.');
    }
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
  }
}
