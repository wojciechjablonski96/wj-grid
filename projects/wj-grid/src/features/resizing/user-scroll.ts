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
    // From right to left `scrollLeft` goes from 0 down to -end.
    const moved = scrollLeft - clamp(this.lastLeft, -end, end);
    // `scrollWidth` is rounded and `scrollLeft` is not: less than a pixel may be only that.
    if (Math.abs(moved) >= 1) {
      this.distance += moved;
    }
    this.lastLeft = scrollLeft;
    return this.distance;
  }
}
