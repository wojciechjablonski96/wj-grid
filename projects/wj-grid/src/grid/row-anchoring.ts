import type { WjGridLayout } from '../core/model/wj-grid-layout';
import { type RowsInView, keptRow } from '../core/logic/kept-row';
import { type RowOffsets, rowAt } from '../core/logic/row-offsets';
import type { DataScroll } from './data-scroll';

/** The data rows a render draws, and what orders and picks them. */
export interface DrawnRows {
  /** The rows of the app. */
  readonly source: readonly unknown[];
  readonly items: readonly unknown[];
  readonly keys: readonly unknown[];
  /** Where each row is, in rem, with its open detail. */
  readonly offsets: RowOffsets;
  /** The keys of the rows whose detail is open (#287). */
  readonly openDetails: ReadonlySet<unknown>;
  /** The index of the row with the focus, on a cell or on its detail; negative without one. */
  readonly active: number;
  /** The root font size, in px. */
  readonly rem: number;
  readonly layout: WjGridLayout;
  /** The sort, the filters and the start of the page: each the same object until it changes. */
  readonly view: readonly unknown[];
}

/** What {@link RowAnchoring} reads and calls. */
export interface RowAnchoringInputs {
  readonly host: HTMLElement;
  readonly dataScroll: Pick<DataScroll, 'nextTop' | 'moveTo' | 'isAtRest'>;
  /** The height of the data rows in view, in rem. */
  readonly bodyHeight: () => number;
  readonly growWithRows: () => boolean;
  /** A drag over cells scrolls the grid by itself. */
  readonly isDragging: () => boolean;
}

/**
 * Keeps what the user sees in place when the app adds, changes or removes rows (#282, D4). The
 * component calls `rowsChange()` from an effect, before the render. A row that comes in at the
 * start of a grid at its start is seen.
 */
export class RowAnchoring {
  private drawn: DrawnRows | null = null;

  constructor(private readonly inputs: RowAnchoringInputs) {}

  /** The render that follows draws `next`. */
  rowsChange(next: DrawnRows): void {
    const old = this.drawn;
    this.drawn = next;
    if (old === null) {
      return;
    }
    const hasOtherRows = hasOnlyOtherRows(old, next);
    if ((!hasOtherRows && !hasOnlyOtherDetails(old, next)) || !this.canMove()) {
      return;
    }
    const inView = this.rowsInView(old);
    if (inView === null || this.showClosedRow(old, next, inView)) {
      return;
    }
    if (hasOtherRows) {
      this.keepInView(old, next, inView);
    } else {
      this.keepAroundDetails(old, next, inView);
    }
  }

  private canMove(): boolean {
    const { host, dataScroll, growWithRows, isDragging } = this.inputs;
    const isShown = host.getClientRects().length > 0;
    return isShown && !growWithRows() && !isDragging() && !dataScroll.isAtRest();
  }

  /**
   * The view started in a detail that closed: its row comes to the top, also when the app changed
   * the row at once, as a form that saves does (#287, D3). Not while another row in view has the
   * focus, which stays in place.
   */
  private showClosedRow(old: DrawnRows, next: DrawnRows, { first, end }: RowsInView): boolean {
    const key = old.keys[first];
    const didClose = old.openDetails.has(key) && !next.openDetails.has(key);
    const top = this.inputs.dataScroll.nextTop();
    if (!didClose || topOf(old, first) >= top) {
      return false;
    }
    const active = next.active >= 0 ? old.keys.indexOf(next.keys[next.active]) : -1;
    const now = next.keys.indexOf(key);
    if (now < 0 || (active > first && active < end)) {
      return false;
    }
    this.moveBy(topOf(next, now) - top);
    return true;
  }

  private keepInView(old: DrawnRows, next: DrawnRows, inView: RowsInView): void {
    const kept = keptRow(old, next, inView);
    if (kept) {
      this.moveBy(topOf(next, kept.now) - topOf(old, kept.before));
    }
  }

  /** The row with the focus stays in place, else the first one in view (#287, D3). */
  private keepAroundDetails(old: DrawnRows, next: DrawnRows, { first, end }: RowsInView): void {
    const kept = next.active >= first && next.active < end ? next.active : first;
    this.moveBy(topOf(next, kept) - topOf(old, kept));
  }

  private rowsInView({ offsets, rem }: DrawnRows): RowsInView | null {
    const top = this.inputs.dataScroll.nextTop();
    const bottom = top / rem + this.inputs.bodyHeight();
    // The browser scrolls whole pixels: a row with less than one in view is scrolled past.
    const start = (top + 1) / rem;
    const { count } = offsets;
    if (count === 0 || bottom <= 0 || start >= offsets.offsetOf(count)) {
      return null;
    }
    return { first: rowAt(offsets, start), end: Math.min(rowAt(offsets, bottom) + 1, count) };
  }

  /** In px. */
  private moveBy(distance: number): void {
    if (Math.abs(distance) >= 1) {
      this.inputs.dataScroll.moveTo(this.inputs.dataScroll.nextTop() + distance);
    }
  }
}

/** The top of a row, in px. */
function topOf({ offsets, rem }: DrawnRows, index: number): number {
  return offsets.offsetOf(index) * rem;
}

/** Whether details opened or closed under the same rows. */
function hasOnlyOtherDetails(old: DrawnRows, next: DrawnRows): boolean {
  return (
    old.openDetails !== next.openDetails && old.items === next.items && old.layout === next.layout
  );
}

/** Whether the app changed its rows, and nothing else changed which are shown, or their order. */
function hasOnlyOtherRows(old: DrawnRows, next: DrawnRows): boolean {
  return (
    old.source !== next.source &&
    old.layout === next.layout &&
    old.view.every((part, index) => Object.is(part, next.view[index]))
  );
}
