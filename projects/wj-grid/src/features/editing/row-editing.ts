import { signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { RowEditingPort } from '../../core/contracts/row-editing-port';
import { rowOfFocus } from '../../core/logic/grid-navigation';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridCellChange } from '../../core/model/wj-grid-cells-change';

/**
 * Tells the app when the user is done with the rows they changed, so that it can save row by row
 * (#281, D6).
 */
export class RowEditing<T> implements KeyHandler {
  /** The keys of the rows the user changed and has not left. */
  private readonly changed = signal<ReadonlySet<unknown>>(new Set());

  /** The rows Escape gave up, among which the user still is. */
  private readonly givenUp = signal<ReadonlySet<unknown>>(new Set());

  /** Focus left an element of the grid. */
  private readonly focusMoves = signal(0);

  constructor(private readonly port: RowEditingPort<T>) {}

  /** The user changes these cells; called before the app hears of it. */
  note(changes: readonly WjGridCellChange<T>[]): void {
    if (this.port.isOn()) {
      const keys = changes.map(({ row }) => this.port.rowKey(row));
      this.changed.update((changed) => new Set([...changed, ...keys]));
    }
  }

  /** Escape on a changed row gives it up. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const key = this.activeRow();
    // From its detail Escape has only left what is in it (#287, D5).
    const isOnCell = this.port.focus.active()?.kind === 'cell';
    const isForRow = this.port.isOn() && isOnCell && this.changed().has(key);
    if (event.key !== 'Escape' || hasAnyModifier(event) || !isForRow) {
      return 'pass';
    }
    event.preventDefault();
    if (event.repeat) {
      // Held since it closed a field or ended a range, which is all the user gave up.
      return 'stop';
    }
    this.changed.update((changed) => new Set([...changed].filter((other) => other !== key)));
    this.givenUp.update((keys) => new Set([...keys, key]));
    this.end([key], false);
    return 'stop';
  }

  onFocusOut(): void {
    this.focusMoves.update((count) => count + 1);
  }

  /** What `settle` waits for; read by the effect that runs it. */
  track(): void {
    this.port.isOn();
    this.changed();
    this.focusMoves();
    this.port.focus.active();
    this.port.staysOpen();
    if (this.changed().size > 0) {
      // A row that was gone may be back.
      this.port.rows();
    }
  }

  /** After a render, when the rows have what the app wrote: ends the rows the user has left. */
  settle(): void {
    if (!this.port.isOn()) {
      this.keepOnly([]);
      return;
    }
    const changed = this.changed();
    const active = this.activeRow();
    const isAmongThem = changed.has(active) || this.givenUp().has(active);
    if (changed.size + this.givenUp().size === 0 || (isAmongThem && !this.isAway())) {
      return;
    }
    // A row that is gone, as while the app reads its rows again, ends when it is back.
    const there = new Set(this.port.rows().map((row) => this.port.rowKey(row)));
    this.keepOnly([...changed].filter((key) => !there.has(key)));
    this.end([...changed], true);
  }

  /** Writes only what changes, as it runs in an effect that reads it. */
  private keepOnly(keys: readonly unknown[]): void {
    if (this.changed().size !== keys.length) {
      this.changed.set(new Set(keys));
    }
    if (this.givenUp().size > 0) {
      this.givenUp.set(new Set());
    }
  }

  private end(keys: readonly unknown[], isKept: boolean): void {
    const rows = new Map(this.port.rows().map((row) => [this.port.rowKey(row), row]));
    for (const key of keys) {
      const row = rows.get(key);
      if (row !== undefined) {
        this.port.emit({ row, isKept });
      }
    }
  }

  private activeRow(): unknown {
    const active = rowOfFocus(this.port.focus.active());
    return active?.place.section === 'data' ? active.rowKey : undefined;
  }

  /** Focus is outside the grid, its menus and dialogs, and the panel of the app's control. */
  private isAway(): boolean {
    const { host, focus } = this.port;
    const focused = focusedFrom(host);
    // An element that a render removed left focus to the page; the grid takes it back.
    const isLost = (focused === null || focused === host.ownerDocument.body) && focus.holds();
    return !host.contains(focused) && !isLost && !this.port.staysOpen();
  }
}
