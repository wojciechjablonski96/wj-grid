import type { ColumnSpan } from '../logic/column-spans';
import type { ErrorHandler, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { WjGridFormulaTexts } from '../i18n/formula-texts';
import type { FormulaPlace } from '../logic/formula-writing';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { FormulaCell } from './formula-editor';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** The control of the cell that is edited, once drawn. */
export interface EditorField {
  /** Moves focus to it, with what it has marked when `marksAll`. */
  focus(marksAll: boolean): void;
  /**
   * What it has now: `null` for what it cannot tell, such as half a date; `undefined` when it waited
   * for typing and nothing was written.
   */
  text(): string | null | undefined;
  /** Marks a part of its text. */
  select(start: number, end: number): void;
}

/** What writes formulas in cells (#887, D15). */
export interface CellFormulaWriter {
  /** `null` where formulas are not calculated: none can be written (D2). */
  readonly texts: Signal<WjGridFormulaTexts | null>;
  /** Begins to write in a cell; the addresses stay as they are until the cell is closed. */
  open(place: FormulaPlace): FormulaCell | null;
}

/** What `CellEditing` reads of the grid and calls on other owners (ADR-0007). */
export interface CellEditingPort<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater' | 'announceAfterPending'>;
  /** Gets why the options of a cell did not load (#786). */
  readonly errorHandler: Pick<ErrorHandler, 'handleError'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'focusTarget'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  /** The marked cells (#276), which end when an editing starts. */
  readonly marks: { clear(): void };
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly counts: Signal<RowCounts>;
  /** The app's row at a place of the page; `null` for a group row, or for none. */
  rowAt(index: number): T | null;
  /** The app's row that a logical row shows, a pinned one too; `null` when it has no cells. */
  rowShownAt(logicalRow: number): T | null;
  /** The keys of the rows of the page, in display order. */
  readonly keys: Signal<readonly unknown[]>;
  /** The rows are drawn, in a table. */
  readonly isOn: Signal<boolean>;
  readonly cellSelection: Signal<boolean>;
  /** The id of the line that says why a value cannot be kept. */
  readonly errorId: string;
  readonly formulas: CellFormulaWriter;
  readonly field: Signal<EditorField | undefined>;
  /** The field that searches a list (#786); what it has is in the `OptionList`. */
  readonly optionField: Signal<Pick<EditorField, 'focus'> | undefined>;
  /** Makes texts equal that differ in case and accents only, in the locale of the grid. */
  readonly fold: Signal<(text: string) => string>;
  /** Draws the grid now, so a field is there before the key that opened it is written. */
  render(): void;
  /** The columns the cell at a place stands for; `row` is the logical row (#288). */
  spanAt(row: number, column: number): ColumnSpan;
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  /** Tells the app what to change. */
  emit(change: WjGridCellsChange<T>): void;
}
