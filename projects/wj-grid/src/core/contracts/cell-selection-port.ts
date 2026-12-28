import type { ColumnSpan } from '../logic/column-spans';
import type { Signal } from '@angular/core';
import type { DataItem } from '../logic/group-rows';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { CellPlace } from '../logic/cell-range';
import type { RowCounts } from '../logic/row-sections';
import type { WjGridRowSelection } from '../model/wj-grid-row-selection';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `CellSelection` reads of the grid and calls on other owners (ADR-0007). */
export interface CellSelectionPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce' | 'announceLater'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'holds'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  /** Cells can be marked: `cellSelection` is on, in a table. */
  readonly isOn: Signal<boolean>;
  /** Whether the rows are drawn; an error takes their place, and the active row stays behind. */
  readonly hasRows: Signal<boolean>;
  /** With `'multiple'`, Ctrl+A is for the rows. */
  readonly rowSelection: Signal<WjGridRowSelection | undefined>;
  readonly counts: Signal<RowCounts>;
  /** The rows of the page and their keys, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly keys: Signal<readonly unknown[]>;
  /** Those of some displayed rows that are rows of the app with cells (#285, #288). */
  rowsWithCells(items: readonly DataItem<T>[]): readonly T[];
  /** The columns the cell at a place stands for; `row` is the logical row (#288). */
  spanAt(row: number, column: number): ColumnSpan;
  isRtl(): boolean;
  /** What to say after the size of the range, `null` for nothing (#292). */
  rangeNote(): string | null;
  /** The logical row a Page key goes to from `row`. */
  pageTarget(row: number, direction: 1 | -1): number;
}

/** The rows of the page and the shown columns, which places of cells count by. */
export interface CellPage {
  readonly keys: readonly unknown[];
  readonly columnIds: readonly string[];
}

/** What the pointer needs of `CellSelection` to mark cells. */
export interface CellRangeCommands {
  /** Another object once a place may mean another cell. */
  readonly page: Signal<CellPage>;
  /** The corner a drag started from, where its row is now; `null` when no drag marks. */
  previewAnchor(): CellPlace | null;
  /** Follows a drag from `anchor` to `end`, without an event or a text. */
  preview(anchor: CellPlace, end: CellPlace): void;
  /** Ends a drag and keeps its range. */
  commit(): void;
  /** Ends a drag: the range and the active cell are as before it. */
  restore(): void;
  /** Whether the drag still has its cells: rows or columns that change end it. */
  isPreviewing(): boolean;
  /** The corner a drag from `pressed` starts from: that of a range that ends there. */
  anchorFor(pressed: CellPlace): CellPlace;
  /** The place of a data cell that can be in a range; `null` for any other cell. */
  placeOfCell(cell: HTMLElement): CellPlace | null;
  /** The place of the cell that is drawn at a place: its own column (#288). */
  drawnPlace(place: CellPlace): CellPlace;
  /** Whether more than one cell is marked. */
  hasRange(): boolean;
}
