import type { Signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../core/contracts/key-handler';
import type { ActiveCell } from '../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';

/** What {@link SortKeyHandler} reads and calls. */
export interface SortKeyDeps<T> {
  /** The shown column at a position, if any. */
  readonly headerAt: (col: number) => WjGridResolvedColumn<T> | undefined;
  readonly active: Signal<ActiveCell | null>;
  /** Sorts from the header; `additive` adds a key (Shift). */
  readonly sort: (columnId: string, additive: boolean) => void;
}

// TODO(stage 7): GridSorting is the key handler.
/**
 * Enter on a sortable header sorts, from the active cell (it may be ahead of DOM focus); Shift
 * adds a key. A held Enter sorts once (#260, § 4).
 */
export class SortKeyHandler<T> implements KeyHandler {
  constructor(private readonly deps: SortKeyDeps<T>) {}

  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.deps.active();
    const header = active?.row === 0 ? this.deps.headerAt(active.col) : undefined;
    const noCommand = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!noCommand || event.key !== 'Enter' || !header?.source.sortable) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.deps.sort(header.id, event.shiftKey);
    }
    return 'stop';
  }
}
