import type { Signal } from '@angular/core';
import type { DataItem, GroupItem } from '../logic/group-rows';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { CellPlace, CellRect } from '../logic/cell-range';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { FormulaBlocks } from '../logic/formula-writing';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';

/** What `CellClipboard` reads of the grid and calls on other owners (ADR-0007). */
export interface CellClipboardPort<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly focus: Pick<FocusCommands, 'focusTarget'>;
  /** The cell of this grid that contains `target`, or is it. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly selection: {
    /** The marked rectangle, else the active cell; `null` when that is no data cell. */
    readonly source: Signal<CellRect | null>;
    hasRange(): boolean;
    /** Marks a range without a text. */
    select(anchor: CellPlace, end: CellPlace): void;
  };
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  /**
   * Not for a row of a tree that is there only for the ones under it (#286, D3), nor for a cell
   * under another one (#288, D8).
   */
  mayWrite(row: T, columnId: string): boolean;
  /** The ids of the columns whose cells are under another one in a row (#288). */
  coveredIn(row: T): ReadonlySet<string>;
  readonly keys: Signal<readonly unknown[]>;
  /** What a cell of a group row or footer shows (#285). */
  groupText(item: GroupItem<T>, column: WjGridResolvedColumn<T>): string;
  /** Cells can be marked: `cellSelection` is on, in a table. */
  readonly isOn: Signal<boolean>;
  /** The grid went away, maybe while the browser asked the user. */
  isDestroyed(): boolean;
  /** Moves formulas and reads those of a text (#887). */
  readonly formulas: FormulaBlocks;
  /** Tells the app what to change. */
  emit(change: WjGridCellsChange<T>): void;
}
