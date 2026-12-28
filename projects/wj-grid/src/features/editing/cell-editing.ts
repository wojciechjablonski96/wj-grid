import { type TemplateRef, computed, signal } from '@angular/core';
import type { CellEditingPort } from '../../core/contracts/cell-editing-port';
import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import {
  type CellEditor,
  type FieldEditor,
  canEdit,
  cellEditor,
  takesTyping,
} from '../../core/logic/cell-editor';
import { isEditableAt, isSameValue } from '../../core/logic/cell-fill';
import { cellName, errorOf, refusalOf } from '../../core/logic/cell-validation';
import { type CellPlace, edgesAt, isSamePlace } from '../../core/logic/cell-range';
import { findFocused } from '../../core/logic/focus-target';
import { firstEditorControl, isInWidget, widgetsOf } from '../../core/logic/grid-widgets';
import { hasAnyModifier, hasCtrlMetaOrAlt, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { placeOf, rowOf } from '../../core/logic/row-sections';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridEditorContext } from '../../core/angular/wj-grid-editor';

/** What edits a cell: a field of the grid, or the template of the column. */
type ColumnEditor<T> = CellEditor<TemplateRef<WjGridEditorContext<T>>>;

/** The cell that is edited; what it has stays as it was at the start. */
export interface EditedCell<T> {
  readonly rowKey: unknown;
  readonly columnId: string;
  readonly editor: ColumnEditor<T>;
  /** The accessible name of the control. */
  readonly label: string;
  /** The text the cell shows, for a value that is not among its options. */
  readonly shown: string;
  /** What is typed takes the place of the value. */
  readonly isTyped: boolean;
  /** For the app's own control. */
  readonly context: WjGridEditorContext<T>;
}

/** What the user made of a cell: nothing new, a value, or one that cannot be kept, and why. */
type Outcome = 'same' | { readonly value: unknown } | { readonly refusal: string };

/** Editing one cell (#279): how it starts, how it ends, and what the app is told. */
export class CellEditing<T> implements KeyHandler, CellMenuCommands {
  readonly edited = signal<EditedCell<T> | null>(null);

  /** Why the field is still open; `null` without a reason. */
  readonly error = signal<string | null>(null);

  /** The edited cell left the page, or may not be edited any longer. */
  readonly isStale = computed(() => {
    const edited = this.edited();
    return edited !== null && this.placeOf(edited) === null;
  });

  /** The value the app's control gave last, not sent yet. */
  private draft: { readonly value: unknown } | null = null;

  /** The last value sent in this editing, which the cell may not have yet. */
  private sent: { readonly value: unknown } | null = null;

  constructor(private readonly port: CellEditingPort<T>) {}

  isEditing(rowKey: unknown, columnId: string): boolean {
    const edited = this.edited();
    return edited !== null && edited.columnId === columnId && edited.rowKey === rowKey;
  }

  /** `aria-readonly` of a cell: the grid says `true`, so only what may be changed says `false`. */
  isReadonly(column: WjGridResolvedColumn<T>, row: T): false | null {
    const canChange = this.port.cellSelection()
      ? isEditableAt(column.source, row)
      : canEdit(column, row);
    return canChange ? false : null;
  }

  // ----- Starting -----

  /** Enter, F2 or a character on the active cell. */
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome {
    const place = this.activePlace();
    if (place === null || !(isEditKey(event) || isCharacter(event)) || !this.canEditAt(place)) {
      return 'pass';
    }
    if (isEditKey(event)) {
      // A held key does nothing: it may be the one that ended the last editing.
      const isForWidgets = event.key === 'Enter' && widgetsOf(cell).length > 0;
      if (isForWidgets && !event.repeat) {
        return 'pass';
      }
      event.preventDefault();
      if (!event.repeat) {
        this.start(place, false);
      }
      return 'stop';
    }
    // Not prevented: the browser writes the character in the field that is there by then.
    return this.start(place, true) ? 'stop' : 'pass';
  }

  onDoubleClick(event: MouseEvent): void {
    const cell = this.port.ownFocusTarget(event.target);
    const place = cell && this.placeOfCell(cell);
    const isOnWidget = cell !== null && isInWidget(event.target as Element, cell);
    if (place && !isOnWidget && this.edited() === null && this.canEditAt(place)) {
      this.start(place, false);
    }
  }

  menuItems({ cell, source }: CellMenuSubject): readonly MenuItem[] {
    const label = this.port.intl.texts().editCell;
    // A range may end on a cell that is not marked (#288, D8).
    const isMarked = edgesAt(source, cell.row, cell.column) !== null;
    return isMarked && this.canEditAt(cell)
      ? [{ id: 'edit', label, kind: 'command', group: 'cells' }]
      : [];
  }

  runMenuItem(_: string, cell: CellPlace): void {
    this.start(cell, false);
  }

  private start(place: CellPlace, isTyped: boolean): boolean {
    const column = this.port.columnModel.resolved()[place.column];
    const row = this.port.rowAt(place.row);
    if (row === null) {
      return false;
    }
    const editor = cellEditor(column, row, this.port.intl.locale());
    const isTakenByTyping = !isTyped || (editor !== null && takesTyping(editor.kind));
    if (editor === null || !isTakenByTyping || this.port.gestures.busy()) {
      return false;
    }
    this.activateCell(place);
    this.port.marks.clear();
    this.port.cellTooltip.hideTooltip();
    this.close();
    const label = cellName(this.port.columnModel.resolved(), column, row);
    // The app's control may answer late, when another cell is edited.
    const whileOpen = (act: () => void): void => {
      if (this.edited() === edited) {
        act();
      }
    };
    const edited: EditedCell<T> = {
      rowKey: this.port.keys()[place.row],
      columnId: column.id,
      editor,
      label,
      shown: column.text(row),
      isTyped,
      context: {
        $implicit: column.value(row),
        row,
        columnId: column.id,
        label,
        error: this.error.asReadonly(),
        errorId: this.port.errorId,
        change: (value) => whileOpen(() => this.onValue(value)),
        commit: () => whileOpen(() => this.endWith('keep')),
        cancel: () => whileOpen(() => this.endWith('drop')),
      },
    };
    this.edited.set(edited);
    this.error.set(errorOf(column, row));
    this.port.render();
    this.focusField(!isTyped);
    return true;
  }

  private focusField(marksAll: boolean): void {
    const field = this.port.field();
    if (field) {
      field.focus(marksAll);
    } else {
      firstEditorControl(this.port.host)?.focus({ preventScroll: true });
    }
  }

  // ----- While a cell is edited -----

  /** The user goes on typing after what could not be read. */
  onInput(): void {
    this.error.set(null);
  }

  /** The value of the app's control. */
  private onValue(value: unknown): void {
    this.draft = { value };
    this.error.set(null);
    // Its panel is drawn elsewhere, and focus may never come back here.
    if (!this.hasFocusInGrid()) {
      this.keepOrExplain();
    }
  }

  private hasFocusInGrid(): boolean {
    const { host } = this.port;
    return host.contains(focusedFrom(host));
  }

  /** Every key pressed in the edited cell. */
  onFieldKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.endWith('drop');
    } else if (event.key === 'Tab' && !hasCtrlMetaOrAlt(event)) {
      event.preventDefault();
      this.goOn(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Enter' && this.endsWithEnter(event)) {
      event.preventDefault();
      if (!event.repeat) {
        this.endWith('keep');
      }
    }
  }

  private endsWithEnter(event: KeyboardEvent): boolean {
    return this.edited()?.editor.kind !== 'largeText' || isCtrlOrMeta(event);
  }

  /** Focus that a press puts on the grid or on the edited cell goes back to the field. */
  takesFocusBack(event: FocusEvent): boolean {
    const edited = this.edited();
    const cell = this.port.ownFocusTarget(event.target);
    const isOnCell =
      edited !== null && cell !== null && cell === event.target && this.isCellOf(edited, cell);
    if (edited === null || !(isOnCell || event.target === this.port.host)) {
      return false;
    }
    this.focusField(false);
    return true;
  }

  /** Focus came to another cell, maybe from a panel of the app's control. */
  onFocusIn(event: FocusEvent): void {
    const edited = this.edited();
    const cell = this.port.ownFocusTarget(event.target);
    if (edited && cell && !this.isCellOf(edited, cell)) {
      this.leave();
    }
  }

  onFocusOut(event: FocusEvent): void {
    const edited = this.edited();
    const field = event.target as Element;
    const next = event.relatedTarget;
    if (edited === null || next === this.port.host) {
      return;
    }
    // Decided after the render, which may have moved the row and focused the field again.
    queueMicrotask(() => {
      const focused = findFocused(this.port.host, next);
      const cell = this.port.ownFocusTarget(focused);
      const isInCell = cell !== null && this.isCellOf(edited, cell);
      if (this.edited() !== edited || isInCell || !field.isConnected) {
        return;
      }
      if (edited.editor.kind === 'template' && cell === null) {
        this.keepOrExplain();
      } else {
        this.leave();
      }
    });
  }

  /** The app's control stays open while focus is outside the grid. */
  staysOpen(): boolean {
    return this.edited()?.editor.kind === 'template';
  }

  // ----- Ending -----

  /** The row or the column went: there is no cell to write any longer. */
  dropStale(): void {
    const edited = this.edited();
    if (edited === null || !this.isStale()) {
      return;
    }
    const isLost = this.hasUnsent(edited.editor);
    this.close();
    if (this.hasFocusInGrid()) {
      // The cell may stay, without its field.
      this.port.focus.focusTarget()?.focus({ preventScroll: true });
    }
    if (isLost) {
      this.port.announcer.announce(this.port.intl.texts().cellNotChanged(null));
    }
  }

  /** Ends with focus on the cell; a value that cannot be read keeps the field open. */
  private endWith(how: 'keep' | 'drop'): void {
    const edited = this.edited();
    if (edited === null || (how === 'keep' && !this.keepOrExplain())) {
      return;
    }
    this.close();
    this.port.focus.focusTarget()?.focus({ preventScroll: true });
  }

  /** Ends where focus went elsewhere. */
  private leave(): void {
    const refusal = this.keep();
    this.close();
    if (refusal !== null) {
      this.port.announcer.announce(this.port.intl.texts().cellNotChanged(refusal));
    }
  }

  /** Tab: keeps the value and edits the next cell of the row that can be. */
  private goOn(step: 1 | -1): void {
    const edited = this.edited();
    const place = edited && this.placeOf(edited);
    if (!edited || !place) {
      return;
    }
    const columns = this.port.columnModel.resolved();
    let column = place.column + step;
    while (columns[column] && !this.canEditAt({ row: place.row, column })) {
      column += step;
    }
    const next = columns[column]?.id;
    if (!this.keepOrExplain()) {
      return;
    }
    // The app may have changed the rows and the columns by now.
    const nextPlace = next === undefined ? null : this.placeOf({ ...edited, columnId: next });
    this.close();
    if (nextPlace === null || !this.start(nextPlace, false)) {
      this.port.focus.focusTarget()?.focus({ preventScroll: true });
    }
  }

  private close(): void {
    this.edited.set(null);
    this.error.set(null);
    this.draft = null;
    this.sent = null;
  }

  /** Sends what is new, or shows and says why not. */
  private keepOrExplain(): boolean {
    const refusal = this.keep();
    if (refusal !== null) {
      this.error.set(refusal);
      this.port.announcer.announce(refusal);
    }
    return refusal === null;
  }

  /** Sends what is new. Why it cannot be kept, or `null` when nothing is left to send. */
  private keep(): string | null {
    const edited = this.edited();
    const place = edited && this.placeOf(edited);
    if (!edited || !place) {
      return null;
    }
    const column = this.port.columnModel.resolved()[place.column];
    const row = this.port.rowAt(place.row)!;
    const outcome = this.outcome(edited.editor, column, row);
    if (outcome !== 'same' && 'refusal' in outcome) {
      return outcome.refusal;
    }
    this.draft = null;
    if (outcome !== 'same') {
      const { value } = outcome;
      this.sent = outcome;
      const previous = column.value(row);
      this.port.emit({ source: 'edit', changes: [{ row, columnId: column.id, value, previous }] });
      this.port.announcer.announceLater(() => this.changeStillToCome(edited, value));
    }
    return null;
  }

  private outcome(editor: ColumnEditor<T>, column: WjGridResolvedColumn<T>, row: T): Outcome {
    if (!this.hasUnsent(editor)) {
      return 'same';
    }
    const value = editor.kind === 'template' ? this.draft?.value : this.readField(editor);
    // The value of an option may be `undefined`.
    const mayBeUndefined = editor.kind === 'template' || editor.kind === 'options';
    if (value === undefined && !mayBeUndefined) {
      return { refusal: this.whyUnread(editor, column) };
    }
    if (isSameValue(value, this.sent === null ? column.value(row) : this.sent.value)) {
      return 'same';
    }
    const refusal = refusalOf(column, value, row);
    return refusal === null ? { value } : { refusal };
  }

  /** A field that is as it started is not read, whatever the cell has by now (D6). */
  private hasUnsent(editor: ColumnEditor<T>): boolean {
    if (editor.kind === 'template') {
      return this.draft !== null;
    }
    const text = this.port.field()?.text();
    return text !== undefined && text !== editor.start;
  }

  private readField(editor: FieldEditor): unknown {
    const text = this.port.field()?.text() ?? null;
    return text === null ? undefined : editor.read(text);
  }

  /** Said when the cell does not show the new value, which focus on it would read. */
  private changeStillToCome(edited: EditedCell<T>, value: unknown): string {
    const place = this.placeOf(edited);
    const column = place && this.port.columnModel.resolved()[place.column];
    const isShown = column && isSameValue(column.value(this.port.rowAt(place.row)!), value);
    return isShown ? '' : this.port.intl.texts().cellChanged;
  }

  private whyUnread({ kind }: ColumnEditor<T>, column: WjGridResolvedColumn<T>): string {
    const texts = this.port.intl.texts();
    if (kind === 'date') {
      return texts.notADate;
    }
    return kind === 'number' && !column.source.parse ? texts.notANumber : texts.notReadable;
  }

  // ----- Places -----

  private canEditAt({ row, column }: CellPlace): boolean {
    const resolved = this.port.columnModel.resolved()[column];
    const item = this.port.rowAt(row);
    const isCell = this.port.isOn() && !!resolved && item !== null;
    return isCell && this.drawnColumn(row, column) === column && canEdit(resolved, item);
  }

  /** The own column of the cell that is drawn at a place (#288, D7). */
  private drawnColumn(row: number, column: number): number {
    return this.port.spanAt(rowOf('data', row, this.port.counts()), column).first;
  }

  /** Where the edited cell is now; `null` when it is gone or may not be edited any longer. */
  private placeOf({
    rowKey,
    columnId,
  }: Pick<EditedCell<T>, 'rowKey' | 'columnId'>): CellPlace | null {
    const place = {
      row: this.port.keys().indexOf(rowKey),
      column: this.port.columnModel.resolved().findIndex(({ id }) => id === columnId),
    };
    return this.canEditAt(place) ? place : null;
  }

  private activePlace(): CellPlace | null {
    const active = this.port.focus.active();
    if (active?.kind !== 'cell' || active.place.section !== 'data') {
      return null;
    }
    const { index } = active.place;
    return { row: index, column: this.drawnColumn(index, active.column) };
  }

  private placeOfCell({ dataset }: HTMLElement): CellPlace | null {
    if (dataset['wjGridCell'] === undefined || dataset['wjGridFullRow'] !== undefined) {
      return null;
    }
    const place = placeOf(Number(dataset['row']), this.port.counts());
    return place.section === 'data' ? { row: place.index, column: Number(dataset['col']) } : null;
  }

  private isCellOf(edited: EditedCell<T>, cell: HTMLElement): boolean {
    const place = this.placeOfCell(cell);
    const columnId = place && this.port.columnModel.resolved()[place.column]?.id;
    return (
      place !== null &&
      columnId === edited.columnId &&
      this.port.keys()[place.row] === edited.rowKey
    );
  }

  /** Focus that is on the cell keeps its column, maybe a covered one. */
  private activateCell(place: CellPlace): void {
    const active = this.port.focus.active();
    const activePlace = this.activePlace();
    const isActive = active?.kind === 'cell' && activePlace && isSamePlace(activePlace, place);
    const column = isActive ? active.column : place.column;
    const position = { row: rowOf('data', place.row, this.port.counts()), column };
    this.port.focus.activate(position, { reveal: 'nearest', moved: true });
  }
}

function isEditKey(event: KeyboardEvent): boolean {
  return !hasAnyModifier(event) && (event.key === 'F2' || event.key === 'Enter');
}

/**
 * A key that writes, or starts to: a dead key and an input method tell no character. Space is the
 * rows' (#275); AltGr comes as Ctrl+Alt on Windows.
 */
function isCharacter(event: KeyboardEvent): boolean {
  const isAltGraph = event.getModifierState('AltGraph');
  const isWriting = [...event.key].length === 1 || event.key === 'Dead' || event.key === 'Process';
  return isWriting && event.key !== ' ' && (isAltGraph || !isCtrlOrMeta(event));
}
