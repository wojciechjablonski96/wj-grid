/** The top and bottom of a box, in px from the top of the viewport. */
export interface Span {
  readonly top: number;
  readonly bottom: number;
}

/**
 * The height of `element` shown in the page, in px: its box clipped by its nearest scrolling
 * ancestor, or by the visual viewport when no ancestor scrolls (#268, D9). 0 when it is out of
 * view.
 */
export function shownHeight(element: HTMLElement): number {
  const box = element.getBoundingClientRect();
  const clip = scrolledSpan(element);
  return Math.max(0, Math.min(box.bottom, clip.bottom) - Math.max(box.top, clip.top));
}

/** The box `element` scrolls in: its nearest scrolling ancestor's, else the visual viewport. */
export function scrolledSpan(element: HTMLElement): Span {
  const ancestor = scrollingAncestor(element);
  return ancestor ? clientSpan(ancestor) : viewportSpan(element.ownerDocument);
}

/**
 * The nearest ancestor that scrolls vertically, below the document's own scroll: null when the
 * page scrolls, or nothing does.
 */
export function scrollingAncestor(element: HTMLElement): HTMLElement | null {
  const doc = element.ownerDocument;
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node === doc.body || node === doc.documentElement) {
      return null;
    }
    const overflow = getComputedStyle(node).overflowY;
    const scrolls = overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
    if (scrolls && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** The box's padding box, without its borders and its horizontal scroll bar. */
export function clientSpan(ancestor: HTMLElement): Span {
  const top = ancestor.getBoundingClientRect().top + ancestor.clientTop;
  return { top, bottom: top + ancestor.clientHeight };
}

/** The part of the page in view: the visual viewport, so a pinch zoom or a keyboard counts. */
function viewportSpan(doc: Document): Span {
  const view = doc.defaultView;
  const visual = view?.visualViewport;
  if (visual) {
    return { top: visual.offsetTop, bottom: visual.offsetTop + visual.height };
  }
  return { top: 0, bottom: view?.innerHeight ?? 0 };
}
