import { isControlColumn } from '../../core/logic/control-columns';
import { computed, signal } from '@angular/core';
import type {
  CellPage,
  CellRangeCommands,
  CellSelectionPort,
} from '../../core/contracts/cell-selection-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import {
  type CellPlace,
  type CellRect,
  dataColumnNear,
  edgesAt,
  isOneCell,
  isSamePlace,
  isSameRange,
  rectBetween,
} from '../../core/logic/cell-range';
import { clamp } from '../../core/logic/clamp';
import { nextCellOver } from '../../core/logic/column-spans';
import { RESERVED } from '../../core/logic/grid-navigation';
import { GroupGap } from '../../core/logic/group-gap';
import { type DataItem, isAppRow } from '../../core/logic/group-rows';
import { isInFullWidthRow, isInWidget } from '../../core/logic/grid-widgets';
import { hasAnyModifier, isSelectAll } from '../../core/logic/key-modifiers';
import { lastRow, placeOf, rowOf } from '../../core/logic/row-sections';
import { areSameKeys } from '../../core/logic/row-selection';
import type { WjGridCellRange } from '../../core/model/wj-grid-cell-range';
import { type HeldCorners, cornersOn } from './held-corners';

/**
 * The range of cells the user marks (#276): Shift with the keys that move, Ctrl+A, Escape and
 * Shift+press. The only writer of the range; a drag goes through {@link CellRangeCommands}.
 */
export class CellSelection<T> implements KeyHandler, CellRangeCommands {
  private readonly held = signal<HeldCorners | null>(null);

  /** A drag runs: what was held before it, for Escape. */
  private readonly beforeDrag = signal<{ readonly held: HeldCorners | null } | null>(null);

  private readonly columnIds = computed(() =>
    this.port.columnModel.resolved().map((column) => column.id),
  );

  /** The same object while the rows and the columns stay as they are, in the same order. */
  readonly page = computed<CellPage>(
    () => ({ keys: this.port.keys(), columnIds: this.columnIds() }),
    { equal: (a, b) => areSameKeys(a.keys, b.keys) && areSameKeys(a.columnIds, b.columnIds) },
  );

  /** Which shown columns have data: the others are of checkboxes. */
  private readonly isDataColumn = computed(() =>
    this.port.columnModel.resolved().map((column) => !isControlColumn(column.source)),
  );

  /** The corners, while the active cell, the rows between them and the columns stay the same. */
  private readonly corners = computed(() => {
    const held = this.held();
    if (held === null) {
      return null;
    }
    const active = this.activePlace();
    const placed = cornersOn(held, this.page());
    const isValid = active !== null && placed !== null && isSamePlace(active, placed.end);
    return isValid ? placed : null;
  });

  /** The marked rectangle; `null` for one cell, which is no range. */
  readonly rect = computed<CellRect | null>(() => {
    const corners = this.corners();
    if (corners === null) {
      return null;
    }
    const rect = rectBetween(corners.anchor, corners.end);
    return isOneCell(rect) ? null : rect;
  });

  /** What a fill repeats: the marked rectangle, else the active cell when it is one of a column. */
  readonly source = computed<CellRect | null>(() => {
    const active = this.isOnFullWidthRow() ? null : this.activeCell();
    return this.rect() ?? (active && rectBetween(active, active));
  });

  /** The marked cells for the app, `null` without a row of its own; the same object until they change. */
  readonly range = computed<WjGridCellRange<T> | null>(
    () => {
      const rect = this.rect();
      const rows =
        rect && this.port.rowsWithCells(this.port.items().slice(rect.firstRow, rect.lastRow + 1));
      // Cells of group rows alone are of no row of the app (#285).
      if (!rect || !rows?.length) {
        return null;
      }
      const isIn = (column: number): boolean =>
        column >= rect.firstColumn && column <= rect.lastColumn && this.isDataColumn()[column];
      return { rows, columnIds: this.columnIds().filter((_, column) => isIn(column)) };
    },
    { equal: isSameRange },
  );

  /** Where the last press could mark from; without a column when the focus was on a control. */
  private noted: { readonly rowKey: unknown; readonly columnId: string | null } | null = null;

  constructor(private readonly port: CellSelectionPort<T>) {}

  /**
   * The edges of the range the cell of a data row is on, for `data-wj-grid-range`; `null` outside it.
   * `row` is the logical row, as the template has it; `lastColumn` the last one the cell covers.
   */
  edges(row: number, column: number, lastColumn = column): string | null {
    const rect = this.rect();
    return rect && edgesAt(rect, row - rowOf('data', 0, this.port.counts()), column, lastColumn);
  }

  /** `aria-selected` of a data cell; `null` when it cannot be marked. */
  isSelected(row: number, column: number): boolean | null {
    if (!this.port.isOn() || !this.isDataColumn()[column]) {
      return null;
    }
    return this.edges(row, column) !== null;
  }

  hasRange(): boolean {
    return this.rect() !== null;
  }

  /** There are corners that no longer hold. */
  readonly isStale = computed(() => this.held() !== null && this.corners() === null);

  /** Ends the range; the active cell stays. */
  clear(): void {
    this.held.set(null);
  }

  /** Forgets corners that no longer hold, so rows sorted back do not bring them to life. */
  dropStale(): void {
    if (this.isStale()) {
      this.held.set(null);
      this.beforeDrag.set(null);
    }
  }

  onKey(event: KeyboardEvent): KeyOutcome {
    if (!this.port.isOn() || event.altKey) {
      return 'pass';
    }
    if (event.key === 'Escape') {
      return this.onEscape(event);
    }
    if (isSelectAll(event)) {
      return this.onSelectAll(event);
    }
    // A new range starts from the cell; one that is there ends where the focus is, covered or not.
    const from = this.corners() === null ? this.activeCell() : this.activePlace();
    if (from === null || !event.shiftKey || event.key === ' ') {
      return 'pass';
    }
    const to = this.targetOf(event, from);
    if (to === null) {
      return 'pass';
    }
    event.preventDefault();
    if (!isSamePlace(from, to)) {
      this.extendTo(to);
    }
    return 'stop';
  }

  /** A press moves focus before anything else, so it marks or ends a range first (D4). */
  onMouseDown(event: MouseEvent, cell: HTMLElement | null): void {
    if (!cell || isInWidget(event.target as Element, cell)) {
      return;
    }
    if (isInFullWidthRow(cell) && event.button === 0) {
      this.held.set(null);
    }
    const place = this.placeOfCell(cell);
    if (!place) {
      return;
    }
    if (event.button === 0 && event.shiftKey) {
      event.preventDefault();
      this.pressWithShift(place);
      cell.focus({ preventScroll: true });
      return;
    }
    const isForMenu = event.button === 2 || event.ctrlKey;
    const rect = this.rect();
    if (isForMenu && rect && edgesAt(rect, place.row, place.column) !== null) {
      event.preventDefault();
    } else {
      this.held.set(null);
    }
  }

  /** Before a press moves the active cell: where Shift would mark from (#278, D6). */
  notePress(): void {
    const row = this.startRow();
    const cell = this.corners()?.anchor ?? this.activeCell();
    this.noted =
      row === null
        ? null
        : { rowKey: this.port.keys()[row], columnId: cell && this.columnIds()[cell.column] };
  }

  /** The row of the page the last press could mark from; `null` when there is none (#883, D8). */
  pressedRow(): number | null {
    const row = this.noted === null ? -1 : this.port.keys().indexOf(this.noted.rowKey);
    return row < 0 ? null : row;
  }

  /** The row that Shift goes on from: of the corner held, else of the focus (#883, D7). */
  startRow(): number | null {
    return this.corners()?.anchor.row ?? (this.port.focus.holds() ? this.activeRow() : null);
  }

  /** The cell the last press could mark from up to `end`; `null` when there is no other. */
  pressStart(end: CellPlace): CellPlace | null {
    const row = this.pressedRow();
    const columnId = this.noted?.columnId ?? null;
    if (row === null || columnId === null) {
      return null;
    }
    const start = { row, column: this.columnIds().indexOf(columnId) };
    return this.canMark(start) && !isSamePlace(start, end) ? start : null;
  }

  markFromPress(end: CellPlace): void {
    const start = this.pressStart(end);
    if (start) {
      this.mark(start, end, null);
    }
  }

  /** Whether a cell of the data rows can be in a range. */
  canMark({ row, column }: CellPlace): boolean {
    return this.port.isOn() && row >= 0 && this.isDataColumn()[column] === true;
  }

  placeOfCell(cell: HTMLElement): CellPlace | null {
    const column = Number(cell.dataset['col']);
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    const canBeMarked = this.port.isOn() && place.section === 'data' && this.isDataColumn()[column];
    return canBeMarked ? { row: place.index, column } : null;
  }

  drawnPlace({ row, column }: CellPlace): CellPlace {
    // A full-width row has no column of its own, so the one of the focus stays (#288, D10).
    const isWithoutCells = this.isFullWidthAt(row);
    const span = this.port.spanAt(rowOf('data', row, this.port.counts()), column);
    return { row, column: isWithoutCells ? column : span.first };
  }

  private isOnFullWidthRow(): boolean {
    const active = this.activePlace();
    return active !== null && this.isFullWidthAt(active.row);
  }

  private isFullWidthAt(row: number): boolean {
    const item = this.port.items()[row];
    return item !== undefined && (item instanceof GroupGap || this.isWithoutCells(item));
  }

  private isWithoutCells(item: DataItem<T>): boolean {
    return isAppRow(item) && this.port.rowsWithCells([item]).length === 0;
  }

  anchorFor(pressed: CellPlace): CellPlace {
    const corners = this.corners();
    return corners && isSamePlace(corners.end, pressed) ? corners.anchor : pressed;
  }

  isPreviewing(): boolean {
    return this.beforeDrag() !== null && !this.isStale();
  }

  previewAnchor(): CellPlace | null {
    return this.isPreviewing() ? (this.corners()?.anchor ?? null) : null;
  }

  preview(anchor: CellPlace, end: CellPlace): void {
    const corners = this.corners();
    const isDrawn =
      corners !== null && isSamePlace(corners.anchor, anchor) && isSamePlace(corners.end, end);
    if (this.isPreviewing() && isDrawn) {
      return;
    }
    if (!this.isPreviewing()) {
      this.beforeDrag.set({ held: corners ?? this.cornersAt(anchor, anchor) });
    }
    this.hold(anchor, end);
    this.activate(end);
  }

  commit(): void {
    this.beforeDrag.set(null);
    this.announceRange();
  }

  restore(): void {
    const held = this.beforeDrag()?.held;
    this.beforeDrag.set(null);
    if (!held) {
      return;
    }
    const before = cornersOn(held, this.page());
    if (before === null) {
      this.held.set(null);
      return;
    }
    this.held.set(before);
    this.activate(before.end, 'nearest');
    this.port.announcer.announce(this.sentence() || this.port.intl.texts().cellsCleared);
  }

  /** From the corner held, else from the active cell; without focus the user saw no such cell. */
  private pressWithShift(place: CellPlace): void {
    if (this.corners() !== null || (this.port.focus.holds() && this.activePlace() !== null)) {
      this.extendTo(place, null);
    } else {
      this.activate(place);
    }
  }

  private onEscape(event: KeyboardEvent): KeyOutcome {
    if (hasAnyModifier(event) || !this.hasRange()) {
      return 'pass';
    }
    event.preventDefault();
    this.held.set(null);
    this.port.announcer.announce(this.port.intl.texts().cellsCleared);
    return 'stop';
  }

  /** Every data cell of the page; where there is none, the browser must not mark the page. */
  private onSelectAll(event: KeyboardEvent): KeyOutcome {
    if (this.port.rowSelection() === 'multiple' || this.isOnRowControl()) {
      return 'pass';
    }
    event.preventDefault();
    if (this.activeRow() !== null) {
      const columns = this.isDataColumn();
      const end = { row: this.port.counts().data - 1, column: columns.lastIndexOf(true) };
      this.mark({ row: 0, column: columns.indexOf(true) }, end, null);
    }
    return 'stop';
  }

  /** On a checkbox or a handle, whose keys are for the rows; the number of a row has none. */
  private isOnRowControl(): boolean {
    const active = this.port.focus.active();
    const column =
      active?.kind === 'cell' ? this.port.columnModel.resolved()[active.column] : undefined;
    return column !== undefined && isControlColumn(column.source) && !column.source.rowNumber;
  }

  /** Where the key goes without Shift, kept in the data cells; `null` for a key that stays. */
  private targetOf(event: KeyboardEvent, from: CellPlace): CellPlace | null {
    const counts = this.port.counts();
    const target = nextCellOver(
      { row: rowOf('data', from.row, counts), column: from.column },
      event.key,
      { ctrl: event.ctrlKey, meta: event.metaKey, shift: false, alt: false },
      {
        rowCount: lastRow(counts),
        columnCount: this.columnIds().length,
        pageTarget: (row, direction) => this.port.pageTarget(row, direction),
        rtl: this.port.isRtl(),
      },
      (row, column) => this.port.spanAt(row, column),
    );
    if (target === null || target === RESERVED) {
      return null;
    }
    return {
      row: clamp(target.row - rowOf('data', 0, counts), 0, counts.data - 1),
      column: dataColumnNear(target.column, from.column, this.isDataColumn()),
    };
  }

  /** Moves the end of the range, and the active cell with it. */
  private extendTo(end: CellPlace, reveal: 'nearest' | null = 'nearest'): void {
    const anchor = this.corners()?.anchor ?? this.activeCell() ?? end;
    this.mark(anchor, end, reveal);
  }

  /** Marks a range, and tells its size. */
  mark(anchor: CellPlace, end: CellPlace, reveal: 'nearest' | null): void {
    this.select(anchor, end, reveal);
    this.announceRange();
  }

  /** Marks a range without a text. */
  select(anchor: CellPlace, end: CellPlace, reveal: 'nearest' | null = null): void {
    this.hold(anchor, end);
    this.port.cellTooltip.hideTooltip();
    this.activate(end, reveal);
  }

  private hold(anchor: CellPlace, end: CellPlace): void {
    this.held.set(this.cornersAt(anchor, end));
  }

  private cornersAt(anchor: CellPlace, end: CellPlace): HeldCorners {
    return { anchor, end, page: this.page() };
  }

  private activate(place: CellPlace, reveal: 'nearest' | null = null): void {
    const row = rowOf('data', place.row, this.port.counts());
    this.port.focus.activate({ row, column: place.column }, { reveal, moved: true });
  }

  private announceRange(): void {
    this.port.announcer.announceLater(() => this.sentence());
  }

  /** The size of the range; `''`, which is not read, when it is gone. */
  private sentence(): string {
    const range = this.range();
    if (range === null) {
      return '';
    }
    const { rows, columnIds } = range;
    const size = this.port.intl.texts().cellsSelected(rows.length, columnIds.length);
    const note = this.port.rangeNote();
    return note === null ? size : `${size}. ${note}`;
  }

  /** The active cell by its own column, when it can be in a range (#288, D7). */
  private activeCell(): CellPlace | null {
    const active = this.activePlace();
    return active && this.drawnPlace(active);
  }

  /** The place of the focus, when it can be in a range; its column may be a covered one. */
  private activePlace(): CellPlace | null {
    const active = this.port.focus.active();
    const row = this.activeRow();
    return row !== null && active?.kind === 'cell' && this.isDataColumn()[active.column]
      ? { row, column: active.column }
      : null;
  }

  /** The row of the page the focus is in, on whatever column. */
  private activeRow(): number | null {
    const active = this.port.focus.active();
    if (!this.port.isOn() || !this.port.hasRows() || active?.kind !== 'cell') {
      return null;
    }
    const isDataRow = active.mode === 'navigation' && active.place.section === 'data';
    return isDataRow && active.place.section === 'data' ? active.place.index : null;
  }
}
