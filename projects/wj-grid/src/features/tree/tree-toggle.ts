import type { WritableSignal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { TreeTogglePort } from '../../core/contracts/tree-toggle-port';
import { arrowDirection } from '../../core/logic/arrow-direction';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { placeOf } from '../../core/logic/row-sections';
import type { TreeRow } from '../../core/logic/row-tree';
import { goToRow } from '../../core/services/go-to-row';
import type { ContentKey } from '../../core/logic/content-key';

/** The button that opens and closes a row. */
const TOGGLE = '[data-wj-grid-tree-toggle]';

/** The models `TreeToggle` writes. */
export interface TreeToggleModels {
  readonly openRows: WritableSignal<Readonly<Record<string, boolean>>>;
  /** What the user closed while a filter takes effect. */
  readonly closedInFilter: WritableSignal<ReadonlySet<unknown>>;
  /** The rows that the user opened, one by one, until they are closed (#885, D7). */
  readonly openedByUser: WritableSignal<ReadonlySet<unknown>>;
}

/**
 * Opens and closes the rows of a tree (#286, D5, D7): its keys, its button and the grid's API. The
 * only writer of its models.
 */
export class TreeToggle<T> implements KeyHandler {
  constructor(
    private readonly models: TreeToggleModels,
    private readonly port: TreeTogglePort<T>,
  ) {}

  /** On the label cell of a row, or on its card: Enter, Left and Right. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const node = this.activeNode();
    if (node === null || hasAnyModifier(event)) {
      return 'pass';
    }
    const isTaken =
      event.key === 'Enter'
        ? this.onEnter(event, node)
        : this.moveIn(node, arrowDirection(event, this.port.isRtl()));
    if (!isTaken) {
      return 'pass';
    }
    event.preventDefault();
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
    const node = place.section === 'data' ? this.nodeAt(place.index) : null;
    if (node && this.hasToggle(node)) {
      this.toggle(node);
    }
    return true;
  }

  /** Whether there is something under a row to show, or to load. */
  hasToggle(node: TreeRow<T>): boolean {
    const { rows } = this.port;
    return rows.childrenOf(node).length > 0 || rows.isPartial(node) || this.isLoading(node);
  }

  isLoading(node: TreeRow<T>): boolean {
    return this.port.rows.loadOf(node) === 'loading';
  }

  /** What is wrong with a row whose load failed; `null` without a failure. */
  failureOf(node: TreeRow<T>): string | null {
    return this.port.rows.loadOf(node) === 'failed'
      ? this.port.intl.texts().rowTreeFailed(this.port.nameOf(node.row))
      : null;
  }

  /** What a row says of its load to a screen reader. */
  loadNote(node: TreeRow<T>): string | null {
    return this.isLoading(node)
      ? this.port.intl.texts().rowTreeLoading(this.port.nameOf(node.row))
      : this.failureOf(node);
  }

  /** `aria-expanded` of a row; `null` without a toggle. */
  expanded(node: TreeRow<T>): boolean | null {
    return this.hasToggle(node) ? this.port.rows.isOpen(node.key) : null;
  }

  /** The name of the button. */
  labelOf(node: TreeRow<T>): string {
    const texts = this.port.intl.texts();
    const name = this.port.nameOf(node.row);
    if (!this.port.rows.isOpen(node.key)) {
      return texts.rowTreeOpen(name);
    }
    return this.port.rows.needsLoad(node) ? texts.rowTreeLoad(name) : texts.rowTreeClose(name);
  }

  /** Opens or closes every row that has others under it, for the app's own buttons. */
  setAllOpen(isOpen: boolean): void {
    const { rows } = this.port;
    if (!rows.isOn()) {
      return;
    }
    const parents = [...rows.tree().byKey.values()].filter(
      (node) => node.children.length > 0 || (this.hasToggle(node) && !rows.needsLoad(node)),
    );
    if (!isOpen) {
      this.models.openedByUser.set(new Set());
    }
    if (rows.isFiltering()) {
      this.models.closedInFilter.set(new Set(isOpen ? [] : parents.map(({ key }) => key)));
      return;
    }
    const open: Record<string, boolean> = { ...this.models.openRows() };
    parents.forEach(({ key }) => (open[String(key)] = isOpen));
    this.models.openRows.set(open);
  }

  /** Opens the closed rows around one, silently, for one who goes to it (#882, D7). */
  openAround(key: unknown): void {
    const { rows } = this.port;
    // Without a tree there is nothing to open, and asking for a node would make one.
    if (!rows.isOn()) {
      return;
    }
    const closed: unknown[] = [];
    for (let node = rows.nodeWith(key)?.parent; node; node = node.parent) {
      if (!rows.isOpen(node.key)) {
        closed.push(node.key);
      }
    }
    if (closed.length === 0) {
      return;
    }
    if (rows.isFiltering()) {
      this.models.closedInFilter.update((before) => without(before, closed));
      return;
    }
    const open = Object.fromEntries(closed.map((above) => [String(above), true]));
    this.models.openRows.update((before) => ({ ...before, ...open }));
  }

  private onEnter(event: KeyboardEvent, node: TreeRow<T>): boolean {
    if (!this.hasToggle(node)) {
      return false;
    }
    if (!event.repeat) {
      this.toggle(node);
    }
    return true;
  }

  /** Right opens, Left closes or goes to the parent; `false` leaves the key to the focus. */
  private moveIn(node: TreeRow<T>, direction: 'in' | 'out' | null): boolean {
    const isOpen = this.expanded(node);
    const opens = isOpen === false || this.port.rows.needsLoad(node);
    if (direction === 'in' && opens) {
      this.toggle(node);
      return true;
    }
    if (direction === 'out' && isOpen) {
      this.openOrClose(node, false);
      return true;
    }
    if (direction !== 'out' || node.parent === null) {
      return false;
    }
    goToRow(this.port, node.parent.key);
    return true;
  }

  /** Writes that a row is closed, for when the filters no longer hold it open: its load failed. */
  closeInModel(key: unknown): void {
    this.writeOpen(key, false);
  }

  private toggle(node: TreeRow<T>): void {
    if (this.port.rows.needsLoad(node)) {
      this.openToLoad(node);
    } else {
      this.openOrClose(node, !this.port.rows.isOpen(node.key));
    }
  }

  /** Opens a row for good, under a filter too, and asks for what is under it (D6). */
  private openToLoad(node: TreeRow<T>): void {
    if (this.port.gestures.busy()) {
      return;
    }
    this.writeOpen(node.key, true);
    if (this.port.rows.isFiltering()) {
      this.setOpen(node.key, true);
    }
    // Last: it may fail at once, and close the row.
    this.port.load(node);
  }

  private openOrClose(node: TreeRow<T>, isOpen: boolean): void {
    if (this.port.gestures.busy()) {
      return;
    }
    this.setOpen(node.key, isOpen);
    this.models.openedByUser.update((opened) =>
      isOpen ? new Set([...opened, node.key]) : without(opened, [node.key]),
    );
    if (isOpen) {
      this.sayOpened(node);
    } else {
      this.port.announcer.announce(this.closedText(node));
    }
  }

  /** Says how many rows are under one, or, when nobody knows yet, has it said as they come. */
  private sayOpened(node: TreeRow<T>): void {
    const { contents, rows } = this.port;
    // The id of a row is a string or a number.
    const key = node.key as ContentKey;
    const count = rows.sizeUnder(node) ?? rows.childrenOf(node).length;
    if (count === 0 && rows.isPartial(node)) {
      contents.more(key);
      return;
    }
    this.port.announcer.announce(this.openedText(node, count));
    contents.open(key);
  }

  private openedText(node: TreeRow<T>, count: number): string {
    const name = this.port.nameOf(node.row);
    return this.loadNote(node) ?? this.port.intl.texts().rowTreeOpened(name, count);
  }

  private closedText({ row }: TreeRow<T>): string {
    return this.port.intl.texts().rowTreeClosed(this.port.nameOf(row));
  }

  private writeOpen(key: unknown, isOpen: boolean): void {
    this.models.openRows.update((open) => ({ ...open, [String(key)]: isOpen }));
  }

  private setOpen(key: unknown, isOpen: boolean): void {
    if (!this.port.rows.isFiltering()) {
      this.writeOpen(key, isOpen);
      return;
    }
    this.models.closedInFilter.update((closed) => {
      const next = new Set(closed);
      if (isOpen) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  /** The row whose label cell, or card, is active. */
  private activeNode(): TreeRow<T> | null {
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.place.section !== 'data') {
      return null;
    }
    const isOnLabel = this.port.layout() === 'cards' || active.column === this.port.labelColumn();
    return isOnLabel ? this.nodeAt(active.place.index) : null;
  }

  private nodeAt(index: number): TreeRow<T> | null {
    return this.port.rows.isOn() ? this.port.rows.nodeWith(this.port.keys()[index]) : null;
  }
}

function without(keys: ReadonlySet<unknown>, left: readonly unknown[]): ReadonlySet<unknown> {
  return new Set([...keys].filter((key) => !left.includes(key)));
}

function isOnToggle(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(TOGGLE) !== null;
}
