import { clamp } from '../../core/logic/clamp';

/**
 * How far an element was scrolled sideways since this began, leaving out what the browser scrolls
 * by itself: content that gets narrower than the scroll pulls it back to the new end (#740).
 */
export class UserScroll {
  private distance = 0;

  private lastLeft: number;

  constructor(private readonly element: HTMLElement) {
    this.lastLeft = element.scrollLeft;
  }

  /**
   * The distance in pixels, signed as `scrollLeft`. Ask before each change of the content's width:
   * what the browser pulls back shows only against the width that made it do so.
   */
  read(): number {
    const { scrollLeft, scrollWidth, clientWidth } = this.element;
    const end = scrollWidth - clientWidth;
    // From right to left `scrollLeft` goes from 0 down to -end. A bounce goes past the end.
    const left = clamp(scrollLeft, -end, end);
    const moved = left - clamp(this.lastLeft, -end, end);
    // `scrollWidth` is rounded and `scrollLeft` is not: at the end, less than a pixel may be that.
    const isRounding = Math.abs(this.lastLeft) > end - 1 && Math.abs(moved) < 1;
    if (!isRounding) {
      this.distance += moved;
    }
    this.lastLeft = left;
    return this.distance;
  }
}
