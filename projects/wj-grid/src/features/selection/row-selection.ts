import { type Signal, type WritableSignal, computed } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type {
  RowSelectionPort,
  SelectableGroup,
  SelectedPart,
} from '../../core/contracts/row-selection-port';
import { isInWidget, isOnSelector } from '../../core/logic/grid-widgets';
import { hasCtrlMetaOrAlt, isCtrlOrMeta, isSelectAll } from '../../core/logic/key-modifiers';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import { areSameKeys, rangeBetween, toggleAll, withRange } from '../../core/logic/row-selection';

/** Where a range starts, and what was selected without it (#275, D4). */
interface RangeStart {
  readonly anchor: unknown;
  readonly base: readonly unknown[];
  /** Whether the anchor was picked, and adds all it selects, open or not (#286, D9). */
  readonly isPicked?: boolean;
  /** The other end of the last range; not set until there is one. */
  readonly target?: unknown;
}

/** What a {@link RangeStart} depends on: with another selection or other rows it is void. */
interface RangeContext {
  readonly selection: readonly unknown[];
  readonly shown: readonly unknown[];
}

interface SelectedCount {
  readonly count: number;
  /** Those that do not pass the filters. */
  readonly hidden: number;
}

/**
 * Row selection (#275): Space, Shift+arrows, Ctrl+A, and clicks when the app wants them. For a
 * user action it is the only writer of the `selectedKeys` model.
 */
export class RowSelection implements KeyHandler {
  /** The keys selected; in `single` mode the first that has a row. */
  private readonly selected = computed<ReadonlySet<unknown>>(() => {
    const keys = this.selectedKeys();
    if (this.port.mode() !== 'single') {
      return new Set(keys);
    }
    return new Set(this.keysOfRows(keys).slice(0, 1));
  });

  /** All the rows, as the header's checkbox shows them; `null` without any. */
  readonly allRows = computed<SelectedPart | null>(() => {
    const keys = this.port.selectableKeys();
    return keys.length === 0 || !this.port.hasRows() ? null : partOf(keys, this.selected());
  });

  /** What the grid says of the rows selected, to show too (#292); `null` for none. */
  readonly status = computed<string | null>(() => {
    // The rows are gone through only while some are selected.
    if (this.port.mode() === undefined || this.selectedKeys().length === 0) {
      return null;
    }
    const shown = this.shownCount();
    return shown.count === 0 ? null : this.sentenceOf(shown);
  });

  /** How many rows under each row of a tree are selected (#286, D9), by its key. */
  private readonly selectedUnder = computed(
    () => this.port.tree()?.countsUnderOf(this.selected()) ?? null,
  );

  /** What each group shown so far has selected (#285), by its key, which the grid keeps too. */
  private readonly groupParts = new Map<unknown, Signal<SelectedPart>>();

  private start: (RangeStart & RangeContext) | null = null;

  /** The data row that was active before the pointer went down, which moves focus. */
  private rowBeforePress: number | null = null;

  constructor(
    private readonly selectedKeys: WritableSignal<readonly unknown[]>,
    private readonly port: RowSelectionPort,
  ) {}

  /** Whether a row is selected; `null` when rows cannot be, for `aria-selected`. */
  isSelected(key: unknown): boolean | null {
    return this.port.mode() === undefined ? null : this.selected().has(key);
  }

  /** What the checkbox of a row shows: in a tree, also of the rows under it (#286, D9). */
  rowPart(key: unknown): SelectedPart {
    const isSelected = this.selected().has(key);
    const selectedUnder = this.selectedUnder()?.get(key) ?? 0;
    if (!isSelected && selectedUnder === 0) {
      return 'none';
    }
    const isWhole = selectedUnder === (this.port.tree()?.countsUnder().get(key) ?? 0);
    return isSelected && isWhole && !this.port.selectsNothing(key) ? 'all' : 'some';
  }

  /** Whether the checkbox of a row does something. */
  canPick(key: unknown): boolean {
    return this.port.groupOf(key) !== null || !this.port.selectsNothing(key);
  }

  /**
   * How many rows of a group are selected, never all of one that is not all here (#785, D9); `null`
   * when it cannot be selected (#285, D10).
   */
  groupPart(key: unknown): SelectedPart | null {
    if (this.port.groupOf(key) === null) {
      return null;
    }
    const part =
      this.groupParts.get(key) ??
      computed(() => {
        const group = this.port.groupOf(key);
        return group ? partOfGroup(group, this.selected()) : 'none';
      });
    this.groupParts.set(key, part);
    return part();
  }

  onKey(event: KeyboardEvent): KeyOutcome {
    if (this.port.mode() === undefined || event.altKey) {
      return 'pass';
    }
    if (isSelectAll(event)) {
      event.preventDefault();
      if (!event.repeat) {
        this.toggleAll();
      }
      return 'stop';
    }
    if (hasCtrlMetaOrAlt(event)) {
      return 'pass';
    }
    if (event.key === ' ' && this.isOnSelectorHeader()) {
      event.preventDefault();
      if (!event.repeat) {
        this.toggleAll();
      }
      return 'stop';
    }
    const index = this.activeRow();
    if (index === null) {
      return 'pass';
    }
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) {
        this.pick(index, event.shiftKey, index);
      }
      return 'stop';
    }
    const step = this.stepOf(event);
    if (step === 0) {
      return 'pass';
    }
    event.preventDefault();
    this.extend(index, index + step);
    return 'stop';
  }

  /**
   * The pointer went down: focus, and with it the active row, moves before the click. Without focus
   * the user has not seen any row as the active one.
   */
  notePress(): void {
    this.rowBeforePress = this.port.focus.holds() ? this.activeRow() : null;
  }

  /**
   * Shift+click selects a range: the browser would mark the text up to it. A press on a checkbox
   * focuses its cell, where the keys work.
   */
  onMouseDown(event: MouseEvent, cell: HTMLElement | null): void {
    if (!cell) {
      return;
    }
    const isRange = event.shiftKey && this.clickedRow(event, cell) !== null;
    if (isRange || isOnSelector(event.target)) {
      event.preventDefault();
      cell.focus({ preventScroll: true });
    }
  }

  /** A click on `cell`, the press having started on `pressed`; `null` without a press. */
  onClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): void {
    const rowBefore = this.rowBeforePress;
    this.rowBeforePress = null;
    const isDrag = pressed !== null && pressed !== cell;
    if (!cell || isDrag || event.altKey) {
      return;
    }
    if (isOnSelector(event.target)) {
      this.onSelectorClick(event, cell, rowBefore);
      return;
    }
    const index = this.clickedRow(event, cell);
    if (index === null) {
      return;
    }
    if (event.shiftKey || isCtrlOrMeta(event)) {
      this.pick(index, event.shiftKey, rowBefore);
    } else if (!hasMarkedText(cell)) {
      this.selectOnly(index);
    }
  }

  /** A click on a checkbox, or beside it in its cell: every row from the header, else its row. */
  private onSelectorClick(event: MouseEvent, cell: HTMLElement, rowBefore: number | null): void {
    const index = this.dataRowOf(cell);
    if (index === null) {
      this.toggleAll();
    } else {
      this.pick(index, event.shiftKey, rowBefore);
    }
  }

  /** Selects or unselects a row, or with Shift the range up to it. */
  private pick(index: number, isRange: boolean, rowBefore: number | null): void {
    if (isRange && this.port.mode() === 'multiple') {
      this.selectRange(index, rowBefore ?? index);
      return;
    }
    const key = this.port.keys()[index];
    const group = this.port.groupOf(key);
    if (group) {
      this.pickGroup(key, group, this.toggled(group.keys(), key));
      return;
    }
    if (this.port.selectsNothing(key)) {
      return;
    }
    // In `single` mode, keys without a row may come before the selected one.
    const isSelected = this.selected().has(key);
    const keys = this.port.mode() === 'multiple' ? this.selectedKeys() : [];
    this.write(isSelected ? keys.filter((other) => other !== key) : [...keys, key]);
    this.startAt(key);
  }

  private selectOnly(index: number): void {
    const key = this.port.keys()[index];
    const group = this.port.groupOf(key);
    if (group) {
      this.pickGroup(key, group, group.keys());
    } else if (!this.port.selectsNothing(key)) {
      this.write([key]);
      this.startAt(key);
    }
  }

  /**
   * Writes the selection that a press on a group gives. One that is not all here can only be
   * unselected: "Italy (1,200)" is never ticked for the 50 rows that are here (#785, D9).
   */
  private pickGroup(key: unknown, group: SelectableGroup, keys: readonly unknown[]): void {
    if (this.problemOf(key) !== null) {
      this.sayProblemOf(key);
      return;
    }
    if (group.isComplete) {
      this.write(keys);
    } else {
      const unselected = this.goingWith([key, ...group.keys()]);
      this.write(this.selectedKeys().filter((other) => !unselected.has(other)));
    }
    this.startAtGroup(key, group);
  }

  /** Why a row that selects others cannot do it; `null` when it can, or unselects some. */
  problemOf(key: unknown): string | null {
    const group = this.port.groupOf(key);
    if (group === null || group.isComplete) {
      return null;
    }
    const { rowGroupNotLoaded, rowTreeNotLoaded } = this.port.intl.texts();
    if (group.isInTree) {
      return this.rowPart(key) === 'none' ? rowTreeNotLoaded : null;
    }
    return this.groupPart(key) === 'none' ? rowGroupNotLoaded : null;
  }

  private sayProblemOf(key: unknown): void {
    this.port.announcer.announceLater(() => this.problemOf(key) ?? '');
  }

  /** The selection with all of `keys`, or without any, nor the row pressed, when it has them all. */
  private toggled(keys: readonly unknown[], ...pressed: readonly unknown[]): readonly unknown[] {
    return toggleAll(this.selectedKeys(), keys, (all) => this.goingWith([...pressed, ...all]));
  }

  /** What is not selected any more with some rows. */
  private goingWith(keys: readonly unknown[]): ReadonlySet<unknown> {
    return this.port.tree()?.goingWith(keys, this.selectedKeys()) ?? new Set(keys);
  }

  /** Every row besides those selected, for the app's own button (D7). */
  selectAll(): void {
    if (this.port.mode() === 'multiple' && this.port.hasRows()) {
      this.write(withRange(this.selectedKeys(), this.port.selectableKeys()));
    }
  }

  /** Selects rows that no key and no click picked: nothing is announced (#286, D9). */
  addSilently(keys: readonly unknown[]): void {
    const selected = withRange(this.selectedKeys(), keys);
    // Rows that are read again are selected already, and the app is not told of nothing.
    if (!areSameKeys(selected, this.selectedKeys())) {
      this.selectedKeys.set(selected);
    }
  }

  /** Every row, or none when all of them are selected (D5). */
  private toggleAll(): void {
    if (this.port.mode() === 'multiple' && this.port.hasRows()) {
      this.write(this.toggled(this.port.selectableKeys()));
    }
  }

  /** Shift+arrow: the active cell goes from row `from` to row `to`, and the range with it (D4). */
  private extend(from: number, to: number): void {
    const active = this.port.focus.active();
    const counts = this.port.counts();
    if (active?.kind !== 'cell' || to < 0 || to >= counts.data) {
      return;
    }
    if (!this.isRunAt(this.port.keys()[from])) {
      this.start = null;
    }
    this.port.focus.activate(
      { row: rowOf('data', to, counts), column: active.column },
      { reveal: 'nearest', moved: true },
    );
    this.selectRange(to, from);
  }

  /** Whether a range goes on from a row: it ended there, or a row of a tree was picked there. */
  private isRunAt(key: unknown): boolean {
    const start = this.validStart();
    const isAtPick = start?.isPicked === true && start.target === undefined;
    return start !== null && key === (isAtPick ? start.anchor : start.target);
  }

  /** The range from the anchor, or from row `from` without one, to row `to` (D4). */
  private selectRange(to: number, from: number): void {
    const shown = this.port.keys();
    const start: RangeStart = this.validStart() ?? {
      anchor: shown[from],
      base: this.selectedKeys(),
    };
    const target = shown[to];
    const range = rangeBetween(shown, start.anchor, target);
    const isWhole = (key: unknown): boolean => start.isPicked === true && key === start.anchor;
    const keys = withRange(
      start.base,
      range.flatMap((key) => this.keysIn(key, isWhole(key))),
    );
    const group = this.port.groupOf(target);
    const isLeftOut = group !== null && !group.isSpread && !group.isComplete;
    if (isLeftOut && areSameKeys(keys, this.selectedKeys())) {
      this.sayProblemOf(target);
    }
    this.write(keys);
    this.keepStart({ ...start, target });
  }

  /**
   * What a row shown adds to a range: a closed group its rows, when all are here; an open one only
   * itself, if it is a row, as the others are shown too, so a range never shrinks as it grows
   * (#285, D10).
   */
  private keysIn(key: unknown, isWhole: boolean): readonly unknown[] {
    const group = this.port.groupOf(key);
    if (group && (isWhole || !group.isSpread)) {
      return group.isComplete ? group.keys() : [];
    }
    return this.port.selectsNothing(key) ? [] : [key];
  }

  /** Later ranges start at `key`, which was just selected or unselected. */
  private startAt(key: unknown): void {
    this.keepStart({ anchor: key, base: this.selectedKeys().filter((other) => other !== key) });
  }

  /** The same for a row that selects others. */
  private startAtGroup(key: unknown, group: SelectableGroup): void {
    if (!group.isInTree) {
      this.keepStart({ anchor: key, base: this.selectedKeys() });
      return;
    }
    const picked = new Set(group.keys());
    const base = this.selectedKeys().filter((other) => !picked.has(other));
    this.keepStart({ anchor: key, base, isPicked: true });
  }

  private keepStart(start: RangeStart): void {
    this.start = { ...start, selection: this.selectedKeys(), shown: this.port.keys() };
  }

  /** The start of the ranges, unless the selection or the rows shown changed since. */
  private validStart(): RangeStart | null {
    const { start } = this;
    const isValid =
      start !== null &&
      areSameKeys(start.selection, this.selectedKeys()) &&
      areSameKeys(start.shown, this.port.keys());
    return isValid ? start : null;
  }

  private write(keys: readonly unknown[]): void {
    if (areSameKeys(keys, this.selectedKeys())) {
      return;
    }
    this.selectedKeys.set(keys);
    this.port.announcer.announceLater(() => this.sentenceOf(this.shownCount()));
  }

  /** How many rows are selected, and how many of them the filters hide (D8). */
  private shownCount(): SelectedCount {
    const selected = this.keysOfRows([...this.selected()]);
    const isKnown = this.port.allKeys() !== null;
    const view = new Set(this.port.viewKeys());
    // A row of another page of a server may pass the filters or not.
    const hidden = isKnown
      ? selected.filter((key) => !view.has(key) && !this.port.selectsNothing(key))
      : [];
    return { count: selected.length, hidden: hidden.length };
  }

  private sentenceOf({ count, hidden }: SelectedCount): string {
    return this.port.intl.texts().rowsSelected(count, hidden);
  }

  /** The keys that have a row, as far as is known. */
  private keysOfRows(keys: readonly unknown[]): readonly unknown[] {
    const all = this.port.allKeys();
    return all === null ? keys : keys.filter((key) => all.has(key));
  }

  /** The index of the active data row on the page; `null` on any other row, or without rows. */
  private activeRow(): number | null {
    const active = this.port.focus.active();
    const isOnDataRow =
      this.port.hasRows() && active?.kind === 'cell' && active.place.section === 'data';
    return isOnDataRow ? active.place.index : null;
  }

  /** The index of the data row a click selects; `null` when it selects none. */
  private clickedRow(event: MouseEvent, cell: HTMLElement): number | null {
    if (this.port.mode() === undefined || !this.port.selectOnClick()) {
      return null;
    }
    if (event.defaultPrevented || isInWidget(event.target as Element, cell)) {
      return null;
    }
    return this.dataRowOf(cell);
  }

  /** The index of a cell's data row on the page; `null` for a header or a pinned row. */
  private dataRowOf(cell: HTMLElement): number | null {
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    return place.section === 'data' ? place.index : null;
  }

  /** The active cell is the header of the checkboxes. */
  private isOnSelectorHeader(): boolean {
    const active = this.port.focus.active();
    return active?.kind === 'cell' && active.row === 0 && this.port.isSelector(active.column);
  }

  /** The rows Shift+Up or Shift+Down moves by; 0 for any other key, and in `single` mode. */
  private stepOf(event: KeyboardEvent): -1 | 0 | 1 {
    if (!event.shiftKey || this.port.mode() !== 'multiple') {
      return 0;
    }
    switch (event.key) {
      case 'ArrowUp':
        return -1;
      case 'ArrowDown':
        return 1;
      default:
        return 0;
    }
  }
}

function partOfGroup(group: SelectableGroup, selected: ReadonlySet<unknown>): SelectedPart {
  const keys = group.keys();
  const part = keys.length === 0 ? 'none' : partOf(keys, selected);
  return part === 'all' && !group.isComplete ? 'some' : part;
}

function partOf(keys: readonly unknown[], selected: ReadonlySet<unknown>): SelectedPart {
  const count = keys.filter((key) => selected.has(key)).length;
  if (count === keys.length) {
    return 'all';
  }
  return count > 0 ? 'some' : 'none';
}

/** The click ends a selection of text that started in the cell. */
function hasMarkedText(cell: HTMLElement): boolean {
  const selection = cell.ownerDocument.getSelection();
  return !!selection && !selection.isCollapsed && cell.contains(selection.anchorNode);
}
