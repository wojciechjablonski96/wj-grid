import { type Box, placeTooltip } from '../../core/logic/placement';
import { DestroyRef, inject } from '@angular/core';

/** Calls `place` when the page or a box in it scrolls, and when the window changes its size. */
export function whenPageMoves(page: Document, place: () => void): void {
  page.addEventListener('scroll', place, { capture: true, passive: true });
  page.defaultView?.addEventListener('resize', place);
  inject(DestroyRef).onDestroy(() => {
    page.removeEventListener('scroll', place, { capture: true });
    page.defaultView?.removeEventListener('resize', place);
  });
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
