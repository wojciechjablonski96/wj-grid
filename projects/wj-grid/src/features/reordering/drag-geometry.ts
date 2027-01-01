import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import { clamp } from '../../core/logic/clamp';
import { slotOf } from '../../core/logic/column-moves';
import type { HeaderBounds } from '../../core/logic/column-order';
import { pinSideOf } from '../../core/logic/pin-layout';
import type { StartedDrag } from './column-press';

/** Where the dragged unit and the slot are, in rem from the top left corner of the content. */
export interface DragPicture {
  /** The top of the pressed row, where both begin. */
  readonly top: number;
  /** How far the pressed row is from the top of the visible box. */
  readonly rowOffset: number;
  readonly heldLeft: number;
  readonly heldWidth: number;
  readonly slotLeft: number;
  /** 0 when nothing of the slot is in view, or the unit covers it. */
  readonly slotWidth: number;
}

/** The two borders of the slot, in px: a narrower one would show more than what is free. */
const NARROWEST_SLOT = 4;

/** Nothing measured yet. */
export const NO_PICTURE: DragPicture = {
  top: 0,
  rowOffset: 0,
  heldLeft: 0,
  heldWidth: 0,
  slotLeft: 0,
  slotWidth: 0,
};

export function isSamePicture(a: DragPicture, b: DragPicture): boolean {
  return (
    a.top === b.top &&
    a.rowOffset === b.rowOffset &&
    a.heldLeft === b.heldLeft &&
    a.heldWidth === b.heldWidth &&
    a.slotLeft === b.slotLeft &&
    a.slotWidth === b.slotWidth
  );
}

/** The left and the right edge of something, in px. */
type Span = Pick<HeaderBounds, 'left' | 'right'>;

/** What a column drag measures of the grid. */
export class DragGeometry<T> {
  constructor(
    private readonly port: Pick<
      ColumnDragPort<T>,
      'host' | 'rootFontSize' | 'columnModel' | 'headerCellOf' | 'isRtl'
    >,
  ) {}

  /**
   * A viewport x as the bounds of the headers count it: from the left edge of the visible box, at
   * scroll 0 for a side that scrolls, so that it holds while the grid scrolls (negative past it in
   * RTL, where `scrollLeft` is); as seen for a stuck side.
   */
  contentX(clientX: number, isStuck: boolean): number {
    return clientX - this.visibleBox().left + (isStuck ? 0 : this.port.host.scrollLeft);
  }

  /** The edges of the shown headers of the column's pin side, so a drag never leaves it. */
  headerBounds(columnId: string, isStuck: boolean): HeaderBounds[] {
    const { columnModel } = this.port;
    const ids = columnModel.resolved().map((column) => column.id);
    const ownSide = pinSideOf(ids, columnModel.chosenSides(), columnId);
    const bounds: HeaderBounds[] = [];
    for (const id of ids.filter((shownId) => ownSide.has(shownId))) {
      const rect = this.port.headerCellOf(id)?.getBoundingClientRect();
      if (rect) {
        const left = this.contentX(rect.left, isStuck);
        bounds.push({ id, left, right: left + rect.width });
      }
    }
    return bounds;
  }

  /**
   * The part of the visible box the scrolling columns show in, in viewport x: inside the stuck
   * areas, so the edge scroll starts at their inner edges.
   */
  scrollingBox(): Span {
    const { left, right } = this.visibleBox();
    const [start, end] = this.stuckInsets();
    return { left: left + start, right: right - end };
  }

  /**
   * The viewport x of the left edge of the unit under a pointer at `clientX`. It stays in the visible
   * part of the content, or anywhere in the content when it is wider than the box. Past the content
   * the grid would get more to scroll, and the unit would keep that room open (#960).
   */
  heldAt(drag: StartedDrag, clientX: number): number {
    const content = this.contentSpan(drag);
    const box = this.visibleBox();
    const fitsInBox = drag.unitWidth <= this.port.host.clientWidth;
    const left = fitsInBox ? Math.max(box.left, content.left) : content.left;
    const right = fitsInBox ? Math.min(box.right, content.right) : content.right;
    return clamp(clientX - drag.grabX, left, right - drag.unitWidth);
  }

  /** Where the content is in the viewport, as wide as it was when the drag began. */
  private contentSpan({ contentWidth }: StartedDrag): Span {
    const { scrollLeft, clientWidth } = this.port.host;
    // In RTL the content begins at the right edge of the box, and `scrollLeft` is negative past it.
    const start = this.port.isRtl() ? clientWidth - contentWidth : 0;
    const left = this.visibleBox().left + start - scrollLeft;
    return { left, right: left + contentWidth };
  }

  /** The unit under a pointer at viewport x `clientX`, and what it leaves of the slot. */
  pictureOf(drag: StartedDrag, clientX: number): DragPicture {
    const { host } = this.port;
    const rem = this.port.rootFontSize();
    const rowOffset =
      drag.row.getBoundingClientRect().top - host.getBoundingClientRect().top - host.clientTop;
    const heldLeft = host.scrollLeft + this.heldAt(drag, clientX) - this.visibleBox().left;
    const held = { left: heldLeft, right: heldLeft + drag.unitWidth };
    const slot = besides(held, this.slotSeen(drag));
    const slotWidth = slot.right - slot.left;
    return {
      top: (host.scrollTop + rowOffset) / rem,
      rowOffset: rowOffset / rem,
      heldLeft: heldLeft / rem,
      heldWidth: drag.unitWidth / rem,
      slotLeft: slot.left / rem,
      slotWidth: slotWidth < NARROWEST_SLOT ? 0 : slotWidth / rem,
    };
  }

  /**
   * The slot in the content: that of a stuck side follows the scroll, that of a scrolling side is
   * cut at the stuck areas, which cover it.
   */
  private slotSeen(drag: StartedDrag): Span {
    const { host } = this.port;
    const slot = slotOf(drag.placement, drag.bounds, drag.unitIds, this.port.isRtl());
    if (!slot) {
      return { left: 0, right: 0 };
    }
    const scroll = host.scrollLeft;
    const shift = drag.isStuck ? scroll : 0;
    const [start, end] = drag.isStuck ? [0, 0] : this.stuckInsets();
    return {
      left: Math.max(slot.left + shift, scroll + start),
      right: Math.min(slot.right + shift, scroll + host.clientWidth - end),
    };
  }

  /** The visible box of the grid in viewport x: its padding box, without the scrollbar. */
  private visibleBox(): Span {
    const left = this.port.host.getBoundingClientRect().left + this.port.host.clientLeft;
    return { left, right: left + this.port.host.clientWidth };
  }

  /** The stuck widths at the left and at the right of the grid, in px. */
  private stuckInsets(): [number, number] {
    const layout = this.port.columnModel.pinLayout();
    const rem = this.port.rootFontSize();
    const [left, right] = this.port.isRtl()
      ? [layout.end, layout.start]
      : [layout.start, layout.end];
    return [left * rem, right * rem];
  }
}

/** What `held` does not cover of `slot`: one piece, as they are of the same width. */
function besides(held: Span, slot: Span): Span {
  return held.left <= slot.left
    ? { left: Math.max(slot.left, held.right), right: slot.right }
    : { left: slot.left, right: Math.min(slot.right, held.left) };
}
