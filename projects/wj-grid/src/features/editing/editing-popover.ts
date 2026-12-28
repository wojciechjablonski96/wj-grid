import { type Box, placeTooltip } from '../../core/logic/placement';
import { listenToScrolls } from '../../core/logic/shadow-root';
import { DestroyRef, afterNextRender, inject } from '@angular/core';

/** Calls `place` when the page or a box in it scrolls, and when the window changes its size. */
export function whenPageMoves(host: Element, place: () => void): void {
  const listeners = new AbortController();
  // Before the first render the host may not be in its shadow root yet.
  afterNextRender(() => {
    const { signal } = listeners;
    listenToScrolls(host, place, signal);
    host.ownerDocument.defaultView?.addEventListener('resize', place, { signal });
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
