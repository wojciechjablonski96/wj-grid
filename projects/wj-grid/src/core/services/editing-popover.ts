import { type Box, boxInside, placeTooltip } from '../logic/placement';
import { isFrom, listenToScrolls } from '../logic/shadow-root';
import { DestroyRef, afterNextRender, inject } from '@angular/core';

/**
 * Calls `place` when the page or a box in it scrolls, but none in `host`, and when the window or the
 * part of it that is seen changes: a keyboard on the screen covers it, or the user zooms in.
 */
export function whenPageMoves(host: Element, place: () => void): void {
  const listeners = new AbortController();
  // Before the first render the host may not be in its shadow root yet.
  afterNextRender(() => {
    const { signal } = listeners;
    const onScroll = (event: Event): void => {
      if (!isFrom(event, host)) {
        place();
      }
    };
    listenToScrolls(host, onScroll, signal);
    const view = host.ownerDocument.defaultView;
    view?.addEventListener('resize', place, { signal });
    view?.visualViewport?.addEventListener('resize', place, { signal });
    view?.visualViewport?.addEventListener('scroll', place, { signal });
  });
  inject(DestroyRef).onDestroy(() => listeners.abort());
}

/** Shows a popover at `anchor`, inside the window; again after a render that moved its row. */
export function showAt(popover: HTMLElement, anchor: Box, isRtl: boolean): void {
  if (!popover.matches(':popover-open')) {
    popover.showPopover();
  }
  const page = popover.ownerDocument.documentElement;
  const { top, left } = placeTooltip(
    anchor,
    { width: popover.offsetWidth, height: popover.offsetHeight },
    { width: page.clientWidth, height: page.clientHeight },
    0,
    isRtl,
  );
  popover.style.top = `${top}px`;
  popover.style.left = `${left}px`;
}

/** Shows a panel with a control on the cell that `host` covers, not under it. */
export function showOver(
  host: HTMLElement,
  panel: HTMLElement,
  control: HTMLElement,
  isRtl: boolean,
): void {
  const { top, left, right } = host.getBoundingClientRect();
  showAt(panel, { top, bottom: top, left, right }, isRtl);
  keepFocus(host, control);
}

/**
 * Shows a panel with a control under the cell that `host` covers, or above it, so the other cells of
 * the row can be pressed (#887, D20). When the cell is scrolled out of view, the panel stays at the
 * edge of the grid.
 */
export function showUnder(
  host: HTMLElement,
  panel: HTMLElement,
  control: HTMLElement,
  isRtl: boolean,
): void {
  showAt(panel, seenBox(host), isRtl);
  keepFocus(host, control);
}

/** The box of what is in a grid; the nearest edge of the grid, or of the window, when it is out of it. */
function seenBox(element: HTMLElement): Box {
  const { clientWidth, clientHeight } = element.ownerDocument.documentElement;
  const page = { top: 0, bottom: clientHeight, left: 0, right: clientWidth };
  const grid = element.closest('wj-grid')!.getBoundingClientRect();
  return boxInside(boxInside(element.getBoundingClientRect(), grid), page);
}

function keepFocus(host: HTMLElement, control: HTMLElement): void {
  // A popover that closes loses the focus.
  const page = host.ownerDocument;
  if (page.activeElement === page.body) {
    control.focus({ preventScroll: true });
  }
}
