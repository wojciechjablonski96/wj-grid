import type { WritableSignal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { RowDetailPort } from '../../core/contracts/row-detail-port';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { placeOf } from '../../core/logic/row-sections';

/** The button that opens and closes the detail of a row. */
const TOGGLE = '[data-wj-grid-detail-toggle]';

/**
 * Opens and closes the details of rows (#287, D4): Enter on the cell with the button, and the button
 * itself. The only writer of `openRowDetails`.
 */
export class RowDetailToggle<T> implements KeyHandler {
  constructor(
    private readonly openRowDetails: WritableSignal<Readonly<Record<string, boolean>>>,
    private readonly port: RowDetailPort<T>,
  ) {}

  /** Enter on the label cell of a row with a detail, or on its card. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const row = event.key === 'Enter' && !hasAnyModifier(event) ? this.activeRow() : null;
    if (row === null || !this.port.details.hasDetail(row)) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.toggle(row);
    }
    return 'stop';
  }

  /** A press on the button leaves the focus on its cell, where the keys work. */
  onMouseDown(event: MouseEvent, cell: HTMLElement | null): void {
    if (cell && isOnToggle(event.target)) {
      event.preventDefault();
      cell.focus({ preventScroll: true });
    }
  }

  /** A click on the button of a row; `true` when it was one, so it does nothing else. */
  onClick(event: MouseEvent, cell: HTMLElement | null): boolean {
    if (!cell || !isOnToggle(event.target)) {
      return false;
    }
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    const row = place.section === 'data' ? this.port.rowAt(place.index) : null;
    if (row !== null && this.port.details.hasDetail(row)) {
      this.toggle(row);
    }
    return true;
  }

  /** `aria-expanded` of a row; `null` without a detail. */
  expanded(row: T): boolean | null {
    return this.port.details.hasDetail(row) ? this.port.details.isOpen(row) : null;
  }

  /** The name of the button, and of the detail. */
  labelOf(row: T): string {
    return this.port.intl.texts().rowDetail(this.port.nameOf(row));
  }

  private toggle(row: T): void {
    if (this.port.gestures.busy()) {
      return;
    }
    const key = this.port.rowKey(row);
    const isOpen = !this.port.details.isOpen(row);
    this.openRowDetails.update((open) => ({ ...open, [String(key)]: isOpen }));
    if (isOpen) {
      this.port.reveal(key);
    }
    const texts = this.port.intl.texts();
    const name = this.port.nameOf(row);
    this.port.announcer.announce(
      isOpen ? texts.rowDetailOpened(name) : texts.rowDetailClosed(name),
    );
  }

  /** The row whose label cell, or card, is active. */
  private activeRow(): T | null {
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.place.section !== 'data' || !this.port.details.isOn()) {
      return null;
    }
    const isOnLabel = this.port.layout() === 'cards' || active.column === this.port.labelColumn();
    return isOnLabel ? this.port.rowAt(active.place.index) : null;
  }
}

function isOnToggle(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TOGGLE) !== null;
}
