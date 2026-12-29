/** The class of a grid whose active cell is in a stuck row: its scroll padding is then 0 up and down. */
export const ACTIVE_IN_STUCK_ROW = 'active-in-stuck-row';

/**
 * Scrolls `element` of the grid `host` into view, clear of the stuck blocks also while the active cell is
 * in one of them (#789, D8). Instant, so a smooth `scroll-behavior` animates nothing.
 */
export function scrollToNearest(host: HTMLElement, element: Element): void {
  const hadNoPadding = host.classList.contains(ACTIVE_IN_STUCK_ROW);
  host.classList.remove(ACTIVE_IN_STUCK_ROW);
  element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  host.classList.toggle(ACTIVE_IN_STUCK_ROW, hadNoPadding);
}
