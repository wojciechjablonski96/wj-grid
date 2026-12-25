import type { WjGridLayout } from '../core/model/wj-grid-card';
import { keptRow } from '../core/logic/kept-row';
import { type RowOffsets, rowAt } from '../core/logic/row-offsets';
import type { DataScroll } from './data-scroll';

/** The data rows a render draws, and what orders and picks them. */
export interface DrawnRows {
  /** The rows of the app. */
  readonly source: readonly unknown[];
  readonly items: readonly unknown[];
  readonly keys: readonly unknown[];
  /** Where each row is, in rem. */
  readonly offsets: RowOffsets;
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
    if (old !== null && hasOnlyOtherRows(old, next) && this.canMove()) {
      this.keepInView(old, next);
    }
  }

  private canMove(): boolean {
    const { host, dataScroll, growWithRows, isDragging } = this.inputs;
    const isShown = host.getClientRects().length > 0;
    return isShown && !growWithRows() && !isDragging() && !dataScroll.isAtRest();
  }

  private keepInView(old: DrawnRows, next: DrawnRows): void {
    const { dataScroll, bodyHeight } = this.inputs;
    const top = dataScroll.nextTop();
    const count = old.offsets.count;
    const bottom = top / old.rem + bodyHeight();
    // The browser scrolls whole pixels: a row with less than one in view is scrolled past.
    const start = (top + 1) / old.rem;
    if (count === 0 || bottom <= 0 || start >= old.offsets.offsetOf(count)) {
      return;
    }
    const first = rowAt(old.offsets, start);
    const end = Math.min(rowAt(old.offsets, bottom) + 1, count);
    const kept = keptRow(old, next, { first, end });
    if (kept === null) {
      return;
    }
    const topBefore = old.offsets.offsetOf(kept.before) * old.rem;
    const moved = next.offsets.offsetOf(kept.now) * next.rem - topBefore;
    if (Math.abs(moved) >= 1) {
      dataScroll.moveTo(top + moved);
    }
  }
}

/** Whether the app changed its rows, and nothing else changed which are shown, or their order. */
function hasOnlyOtherRows(old: DrawnRows, next: DrawnRows): boolean {
  return (
    old.source !== next.source &&
    old.layout === next.layout &&
    old.view.every((part, index) => Object.is(part, next.view[index]))
  );
}
