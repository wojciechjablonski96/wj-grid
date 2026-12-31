import { type TemplateRef, computed, signal } from '@angular/core';
import type { CellEditingPort, EditorField } from '../../core/contracts/cell-editing-port';
import type { FormulaCell, FormulaEditor, Refusal } from '../../core/contracts/formula-editor';
import type { CellMenuCommands, CellMenuSubject } from '../../core/contracts/cell-menu-commands';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import type { MenuItem } from '../../core/contracts/menu-contributor';
import { cellChange, hasFormulaAt } from '../../core/logic/cell-change';
import {
  type CellEditor,
  type SearchEditor,
  cellEditor,
  takesTyping,
} from '../../core/logic/cell-editor';
import { isEditableAt } from '../../core/logic/cell-fill';
import { isSameValue } from '../../core/logic/same-value';
import { cellName, errorOf, refusalOfWritten } from '../../core/logic/cell-validation';
import { type CellPlace, edgesAt } from '../../core/logic/cell-range';
import { findFocused } from '../../core/logic/focus-target';
import { firstEditorControl, isInWidget, widgetsOf } from '../../core/logic/grid-widgets';
import { hasAnyModifier, hasCtrlMetaOrAlt, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { rowOf } from '../../core/logic/row-sections';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridEditorContext } from '../../core/angular/wj-grid-editor';
import { type CellIdentity, CellPlaces } from './cell-places';
import { CellPointing, type OpenFormula } from './cell-pointing';
import { type Outcome, fieldOutcome, givenValue } from './field-outcome';
import { type OptionChoice, OptionList } from './option-list';

/** What can edit the cells of a column: a field of the grid, or the template of the column. */
type ColumnEditor<T> = CellEditor<TemplateRef<WjGridEditorContext<T>>>;

/** A list to search, once it is open (#786). */
interface OpenSearch {
  readonly kind: 'search';
  readonly list: OptionList;
}

/** What edits the cell. */
type OpenEditor<T> = Exclude<ColumnEditor<T>, SearchEditor> | OpenSearch | FormulaEditor;

/** The same, before it is open. */
type FoundEditor<T> = ColumnEditor<T> | { readonly kind: 'formula' };

/** How an editing starts. */
interface Opening {
  /** What is typed takes the place of the value. */
  readonly isTyped: boolean;
  /** The field for formulas is asked for (#887, D15); a cell with a formula has no other. */
  readonly isFormula: boolean;
}

const EDIT: Opening = { isTyped: false, isFormula: false };

/** The cell that is edited; what it has stays as it was at the start. */
export interface EditedCell<T> extends CellIdentity {
  readonly editor: OpenEditor<T>;
  /** Reads the formulas written in the field; `null` where none can be. */
  readonly formula: FormulaCell | null;
  /** The accessible name of the control. */
  readonly label: string;
  /** The text the cell shows, for a value that is not among its options. */
  readonly shown: string;
  /** What is typed takes the place of the value. */
  readonly isTyped: boolean;
  /** For the app's own control. */
  readonly context: WjGridEditorContext<T>;
}

/** The cell a list is opened for. */
type OpenedCell<T> = Pick<EditedCell<T>, 'rowKey' | 'columnId' | 'shown' | 'isTyped'>;

/** How an editing ends: by a key or a click, or since focus left. A list keeps less then (#786, D6). */
type ListEnd = 'chosen' | 'left';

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

  /** The last press chose an option of a list, which is gone since. */
  private hasChosenByPress = false;

  /** The presses that write in an open formula (#887, D20). */
  readonly pointing: CellPointing<T>;

  private readonly places: CellPlaces<T>;

  constructor(private readonly port: CellEditingPort<T>) {
    this.places = new CellPlaces(port);
    this.pointing = new CellPointing(port, this.places, () => this.openFormula());
  }

  isEditing(rowKey: unknown, columnId: string): boolean {
    const edited = this.edited();
    return edited !== null && edited.columnId === columnId && edited.rowKey === rowKey;
  }

  /** `aria-readonly` of a cell: the grid says `true`, so only what may be changed says `false`. */
  isReadonly(column: WjGridResolvedColumn<T>, row: T): false | null {
    const canChange = this.port.cellSelection()
      ? isEditableAt(column.source, row)
      : this.places.canEdit(column, row) || this.places.canWriteFormula(column, row);
    return canChange ? false : null;
  }

  // ----- Starting -----

  /** Enter, F2 or a character on the active cell. */
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome {
    const place = this.places.active();
    if (place === null) {
      return 'pass';
    }
    if (isEditKey(event)) {
      return this.places.canEditAt(place) ? this.onEditKey(event, cell, place) : 'pass';
    }
    // Not prevented: the browser writes the character in the field that is there by then.
    return isCharacter(event) && this.startTyping(place, event.key) ? 'stop' : 'pass';
  }

  private onEditKey(event: KeyboardEvent, cell: HTMLElement, place: CellPlace): KeyOutcome {
    // A held key does nothing: it may be the one that ended the last editing.
    const isForWidgets = event.key === 'Enter' && widgetsOf(cell).length > 0;
    if (isForWidgets && !event.repeat) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.start(place, EDIT);
    }
    return 'stop';
  }

  private startTyping(place: CellPlace, key: string): boolean {
    const isFormula = key === '=' && this.places.takesFormulasAt(place);
    const canStart = isFormula
      ? this.places.canWriteFormulaAt(place)
      : this.places.canEditAt(place);
    return canStart && this.start(place, { isTyped: true, isFormula });
  }

  private openFormula(): OpenFormula | null {
    const edited = this.edited();
    return edited?.editor.kind === 'formula' ? { ...edited, editor: edited.editor } : null;
  }

  /** A press anywhere in the grid. */
  onMouseDown(event: MouseEvent): void {
    // The second press of a double click belongs to the first.
    if (event.detail < 2) {
      this.hasChosenByPress = false;
    }
  }

  onDoubleClick(event: MouseEvent): void {
    // It began on the option of a list, and ends on the cell that was under it.
    if (this.hasChosenByPress) {
      return;
    }
    const cell = this.port.ownFocusTarget(event.target);
    const place = cell && this.places.ofElement(cell);
    const isOnWidget = cell !== null && isInWidget(event.target as Element, cell);
    if (place && !isOnWidget && this.edited() === null && this.places.canEditAt(place)) {
      this.start(place, EDIT);
    }
  }

  menuItems({ cell, source }: CellMenuSubject): readonly MenuItem[] {
    // A range may end on a cell that is not marked (#288, D8).
    if (edgesAt(source, cell.row, cell.column) === null) {
      return [];
    }
    const items: MenuItem[] = [];
    if (this.places.canEditAt(cell)) {
      const label = this.port.intl.texts().editCell;
      items.push({ id: 'edit', label, kind: 'command', group: 'cells', icon: 'edit' });
    }
    const label = this.port.formulas.texts()?.writeFormula;
    if (label !== undefined && this.canStartFormula(cell)) {
      items.push({ id: 'formula', label, kind: 'command', group: 'cells', icon: 'calculate' });
    }
    return items;
  }

  /** In a cell with a formula, "Edit" opens the same field. */
  private canStartFormula(place: CellPlace): boolean {
    const column = this.port.columnModel.resolved()[place.column];
    return (
      this.places.canWriteFormulaAt(place) && !hasFormulaAt(column, this.port.rowAt(place.row)!)
    );
  }

  runMenuItem(id: string, cell: CellPlace): void {
    this.start(cell, { isTyped: false, isFormula: id === 'formula' });
  }

  private start(place: CellPlace, opening: Opening): boolean {
    const column = this.port.columnModel.resolved()[place.column];
    const row = this.port.rowAt(place.row);
    const editor = row === null ? null : this.editorFor(column, row, opening);
    if (row === null || editor === null || this.port.gestures.busy()) {
      return false;
    }
    const position = {
      row: rowOf('data', place.row, this.port.counts()),
      column: this.places.focusColumn(place),
    };
    this.port.focus.activate(position, { reveal: 'nearest', moved: true });
    this.port.marks.clear();
    this.port.cellTooltip.hideTooltip();
    // First, as an open formula keeps the addresses as they were.
    this.close();
    const edited = this.open(place, editor, column, opening.isTyped);
    this.edited.set(edited);
    // The field for formulas has a line of its own.
    this.error.set(edited.editor.kind === 'formula' ? null : errorOf(column, row));
    this.port.render();
    this.focusField(!opening.isTyped);
    return true;
  }

  /** What would edit a cell; `null` when nothing does, or not in this way. */
  private editorFor(
    column: WjGridResolvedColumn<T>,
    row: T,
    { isTyped, isFormula }: Opening,
  ): FoundEditor<T> | null {
    if (isFormula || hasFormulaAt(column, row)) {
      return this.places.canWriteFormula(column, row) ? { kind: 'formula' } : null;
    }
    const editor = cellEditor(column, row, this.port.intl.locale());
    return editor && (!isTyped || takesTyping(editor.kind)) ? editor : null;
  }

  private open(
    place: CellPlace,
    editor: FoundEditor<T>,
    column: WjGridResolvedColumn<T>,
    isTyped: boolean,
  ): EditedCell<T> {
    const row = this.port.rowAt(place.row)!;
    const label = cellName(this.port.columnModel.resolved(), column, row);
    // The app's control may answer late, when another cell is edited.
    const whileOpen = (act: () => void): void => {
      if (this.edited() === edited) {
        act();
      }
    };
    const cell = {
      rowKey: this.port.keys()[place.row],
      columnId: column.id,
      shown: column.text(row),
      isTyped,
    };
    const edited: EditedCell<T> = {
      ...cell,
      ...this.openEditor(editor, cell, column, row),
      label,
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
    return edited;
  }

  private openEditor(
    editor: FoundEditor<T>,
    cell: OpenedCell<T>,
    column: WjGridResolvedColumn<T>,
    row: T,
  ): Pick<EditedCell<T>, 'editor' | 'formula'> {
    if (editor.kind === 'search') {
      return { editor: this.openSearch(editor, cell), formula: null };
    }
    const canWrite = takesText(editor.kind) && this.places.canWriteFormula(column, row);
    const formula = canWrite ? this.port.formulas.open({ row, columnId: column.id }) : null;
    if (editor.kind !== 'formula') {
      return { editor, formula };
    }
    const start = { isTyped: cell.isTyped, error: errorOf(column, row) };
    return { editor: formula!.field(start), formula };
  }

  private openSearch({ options }: SearchEditor, cell: OpenedCell<T>): OpenSearch {
    const { intl, announcer, errorHandler, fold } = this.port;
    const list = new OptionList({
      options,
      shown: cell.shown,
      isTyped: cell.isTyped,
      value: this.places.valueSignalOf(cell),
      fold: fold(),
      announcer,
      errorHandler,
      texts: () => intl.texts(),
    });
    return { kind: 'search', list };
  }

  private focusField(marksAll: boolean): void {
    const field = this.textField() ?? this.port.optionField();
    if (field) {
      field.focus(marksAll);
    } else {
      firstEditorControl(this.port.host)?.focus({ preventScroll: true });
    }
  }

  /** The field with a text that the user writes, of the grid or for a formula. */
  private textField(): EditorField | undefined {
    const editor = this.edited()?.editor;
    return editor?.kind === 'formula' ? editor : this.port.field();
  }

  // ----- While a cell is edited -----

  /** The user goes on typing after what could not be read. */
  onInput(): void {
    this.error.set(null);
  }

  /** A click chose an option of the list. */
  onChosen(): void {
    this.hasChosenByPress = true;
    this.endWith('keep');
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
      edited !== null &&
      cell !== null &&
      cell === event.target &&
      this.places.isElementOf(edited, cell);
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
    if (edited && cell && !this.places.isElementOf(edited, cell)) {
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
      const isInCell = cell !== null && this.places.isElementOf(edited, cell);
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
    // What was sent was chosen, and the app may have moved the focus when it heard of it.
    const refusal = this.keep(this.sent === null ? 'left' : 'chosen');
    this.close();
    if (refusal !== null) {
      this.port.announcer.announce(this.port.intl.texts().cellNotChanged(refusal.refusal));
    }
  }

  /** Tab: keeps the value and edits the next cell of the row that can be. */
  private goOn(step: 1 | -1): void {
    const edited = this.edited();
    const place = edited && this.places.find(edited);
    if (!edited || !place) {
      return;
    }
    const columns = this.port.columnModel.resolved();
    let column = place.column + step;
    while (columns[column] && !this.places.canEditAt({ row: place.row, column })) {
      column += step;
    }
    const next = columns[column]?.id;
    if (!this.keepOrExplain()) {
      return;
    }
    // The app may have changed the rows and the columns by now.
    const nextPlace = next === undefined ? null : this.places.find({ ...edited, columnId: next });
    this.close();
    if (nextPlace === null || !this.start(nextPlace, EDIT)) {
      this.port.focus.focusTarget()?.focus({ preventScroll: true });
    }
  }

  private close(): void {
    this.endEditor();
    this.edited.set(null);
    this.error.set(null);
    this.draft = null;
    this.sent = null;
  }

  private endEditor(): void {
    const edited = this.edited();
    if (edited?.editor.kind === 'search') {
      edited.editor.list.end();
    }
    edited?.formula?.close();
  }

  /** The grid goes: nothing more is asked for the open list, and nothing is sent or said. */
  destroy(): void {
    this.endEditor();
  }

  /** Sends what is new, or shows and says why not. */
  private keepOrExplain(): boolean {
    const refusal = this.keep('chosen');
    if (refusal !== null) {
      this.explain(refusal);
    }
    return refusal === null;
  }

  private explain({ refusal, wrongPart }: Refusal): void {
    const editor = this.edited()?.editor;
    if (editor?.kind !== 'formula') {
      this.port.announcer.announce(refusal);
      this.showRefusal(editor, refusal);
    } else if (!editor.explain(refusal)) {
      // Its line is a status, which says only what is new in it.
      this.port.announcer.announce(refusal);
    }
    if (wrongPart) {
      this.textField()?.select(wrongPart.start, wrongPart.end);
    }
  }

  private showRefusal(editor: OpenEditor<T> | undefined, refusal: string): void {
    if (editor?.kind === 'search' && editor.list.status() !== 'here') {
      // The line in place of the options says it already.
      editor.list.hurry();
    } else {
      this.error.set(refusal);
    }
  }

  /** Sends what is new. Why it cannot be kept, or `null` when nothing is left to send. */
  private keep(end: ListEnd): Refusal | null {
    const edited = this.edited();
    const place = edited && this.placeOf(edited);
    if (!edited || !place) {
      return null;
    }
    const column = this.port.columnModel.resolved()[place.column];
    const row = this.port.rowAt(place.row)!;
    // What calculates can go while a field of the grid is open.
    const formula = this.places.canWriteFormulaAt(place) ? edited.formula : null;
    const outcome = this.outcome(this.given({ ...edited, formula }, column, end), column, row);
    if (outcome !== 'same' && 'refusal' in outcome) {
      return outcome;
    }
    this.draft = null;
    if (outcome !== 'same') {
      const { value } = outcome;
      this.sent = outcome;
      this.port.emit({ source: 'edit', changes: [cellChange(column, row, value)] });
      this.port.announcer.announceLater(() => this.changeStillToCome(edited, value));
    }
    return null;
  }

  /** Where the edited cell is; `null` when its field cannot write to it any longer. */
  private placeOf(edited: EditedCell<T>): CellPlace | null {
    const place = this.places.find(edited);
    const isLost =
      edited.editor.kind === 'formula' && !!place && !this.places.canWriteFormulaAt(place);
    return isLost ? null : place;
  }

  /** What the user gave, before it is checked. */
  private given(
    { editor, formula }: EditedCell<T>,
    { source }: WjGridResolvedColumn<T>,
    end: ListEnd,
  ): Outcome {
    switch (editor.kind) {
      case 'template':
        return this.draft ? givenValue(this.draft.value) : 'same';
      case 'search':
        return this.optionOf(editor.list.choice(end));
      default:
        return this.hasUnsent(editor)
          ? fieldOutcome(
              { editor, formula, source },
              this.textField()?.text() ?? null,
              this.port.intl.texts(),
            )
          : 'same';
    }
  }

  private optionOf(choice: OptionChoice | undefined): Outcome {
    if (choice === undefined) {
      return 'same';
    }
    if (!('missing' in choice)) {
      return givenValue(choice.value);
    }
    const { notAnOption, optionsLoading, optionsFailed } = this.port.intl.texts();
    const refusals = { none: notAnOption, loading: optionsLoading, failed: optionsFailed };
    return { refusal: refusals[choice.missing] };
  }

  /** What becomes of what the user gave. */
  private outcome(given: Outcome, column: WjGridResolvedColumn<T>, row: T): Outcome {
    if (given === 'same' || 'refusal' in given) {
      return given;
    }
    const { value, result } = given;
    if (isSameValue(value, this.sent === null ? column.stored(row) : this.sent.value)) {
      return 'same';
    }
    const refusal = refusalOfWritten(column, value, result, row);
    return refusal === null ? given : { refusal };
  }

  /** A field that is as it started is not read, whatever the cell has by now (D6). */
  private hasUnsent(editor: OpenEditor<T>): boolean {
    if (editor.kind === 'template') {
      return this.draft !== null;
    }
    if (editor.kind === 'search') {
      return editor.list.choice('chosen') !== undefined;
    }
    const text = this.textField()?.text();
    return text !== undefined && text !== editor.start;
  }

  /** Said when the cell does not show the new value, which focus on it would read. */
  private changeStillToCome(edited: EditedCell<T>, value: unknown): string {
    const place = this.places.find(edited);
    const column = place && this.port.columnModel.resolved()[place.column];
    const isShown = column && isSameValue(column.stored(this.port.rowAt(place.row)!), value);
    return isShown ? '' : this.port.intl.texts().cellChanged;
  }
}

/** Whether what is typed in an editor is a text, which may be a formula. */
function takesText(kind: FoundEditor<unknown>['kind']): boolean {
  return kind === 'text' || kind === 'number' || kind === 'largeText' || kind === 'formula';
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
