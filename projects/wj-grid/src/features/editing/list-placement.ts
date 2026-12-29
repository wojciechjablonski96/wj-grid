import { type Box, boxInside, placeMenu } from '../../core/logic/placement';

/** The tallest the popover is, in rem. */
const MAX_HEIGHT = 18;

/** The line in place of the options, "No options", in rem. */
const EMPTY_HEIGHT = 2.25;

/** The reason of a refusal, on the two lines it takes in a narrow list, in rem. */
const REASON_HEIGHT = 3.5;

/** What decides the place of the list of a cell, in pixels of the window. */
export interface ListSurroundings {
  readonly cell: DOMRect;
  readonly grid: DOMRect;
  /** The height of all the options, found or not. */
  readonly optionsHeight: number;
  /** Options are on their way: the popover gets no lower until they are here. */
  readonly keepsHeight: boolean;
  readonly isRtl: boolean;
}

/** The part of the window that is seen: less than all of it with a keyboard on it, or zoomed in. */
interface SeenPart {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Keeps the list of a cell beside it (#786, D8). The side is chosen for the tallest the list can be,
 * and again only when the cell or the window moves, so a list that gets shorter stays where it is.
 */
export class ListPlacement {
  private isBelow = true;

  /** The height of the popover when it had its options last, in pixels. */
  private height = 0;

  /** Where the cell and the window were when the side was chosen. */
  private chosenFor = '';

  place(popover: HTMLElement, surroundings: ListSurroundings): void {
    const { cell, grid, optionsHeight, isRtl, keepsHeight } = surroundings;
    popover.style.minInlineSize = `min(${cell.width}px, 100vi)`;
    const page = popover.ownerDocument;
    const seen = seenPart(page);
    // `placeMenu` counts from the corner of what is seen.
    const anchor = movedBy(boxInside(cell, grid), -seen.left, -seen.top);
    const rem = Number.parseFloat(getComputedStyle(page.documentElement).fontSize);
    // With room for a reason that may come: the side does not change then.
    const needed = Math.max(EMPTY_HEIGHT * rem, optionsHeight) + REASON_HEIGHT * rem;
    const height = Math.min(MAX_HEIGHT * rem, needed);
    const { top, left } = placeMenu(anchor, { width: popover.offsetWidth, height }, seen, 0, isRtl);
    this.chooseSide(JSON.stringify([anchor, seen]), top >= anchor.bottom);

    const room = this.isBelow ? seen.height - anchor.bottom : anchor.top;
    // From below, the lower edge would move with the height of the list.
    const fromBottom = page.documentElement.clientHeight - (anchor.top + seen.top);
    const maxHeight = `min(${MAX_HEIGHT}rem, ${Math.max(0, room)}px)`;
    popover.style.maxBlockSize = maxHeight;
    popover.style.minBlockSize = keepsHeight ? `min(${this.height}px, ${maxHeight})` : '';
    popover.style.left = `${left + seen.left}px`;
    popover.style.top = this.isBelow ? `${anchor.bottom + seen.top}px` : 'auto';
    popover.style.bottom = this.isBelow ? 'auto' : `${fromBottom}px`;
    if (!keepsHeight) {
      this.height = popover.offsetHeight;
    }
  }

  private chooseSide(situation: string, isBelow: boolean): void {
    if (situation !== this.chosenFor) {
      this.chosenFor = situation;
      this.isBelow = isBelow;
    }
  }
}

function seenPart(page: Document): SeenPart {
  const seen = page.defaultView?.visualViewport;
  const { clientWidth, clientHeight } = page.documentElement;
  return {
    left: seen?.offsetLeft ?? 0,
    top: seen?.offsetTop ?? 0,
    width: seen?.width ?? clientWidth,
    height: seen?.height ?? clientHeight,
  };
}

function movedBy(box: Box, x: number, y: number): Box {
  return {
    top: box.top + y,
    bottom: box.bottom + y,
    left: box.left + x,
    right: box.right + x,
  };
}
