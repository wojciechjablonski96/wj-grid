import { parentAcrossRoots } from './shadow-root';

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
    if (scrollsVertically(node)) {
      return node;
    }
  }
  return null;
}

/**
 * What a drag inside `list` scrolls (#858, D6): the nearest element around it that scrolls, else
 * the page, or null when nothing may. Nothing behind a dialog, a popover or a drawer scrolls: they
 * are `position: fixed`, which ends the search.
 */
export function listScroller(list: HTMLElement): HTMLElement | null {
  const { body, documentElement } = list.ownerDocument;
  let node = boxAround(list);
  while (node && node !== body && node !== documentElement) {
    if (scrollsVertically(node)) {
      return node as HTMLElement;
    }
    if (getComputedStyle(node).position === 'fixed') {
      return null;
    }
    node = boxAround(node);
  }
  return pageScroller(list.ownerDocument);
}

/** What `element` is drawn in: the slot that shows it, for the content of a web component. */
function boxAround(element: Element): Element | null {
  return element.assignedSlot ?? parentAcrossRoots(element);
}

/** The part in view of what `listScroller` found: its box, cut by the visual viewport. */
export function scrollerSpan(scroller: HTMLElement | null, doc: Document): Span {
  const view = viewportSpan(doc);
  if (!scroller || scroller === doc.scrollingElement) {
    return view;
  }
  const box = clientSpan(scroller);
  return { top: Math.max(box.top, view.top), bottom: Math.min(box.bottom, view.bottom) };
}

/** Whether there is something to scroll in `node`, and the user may. */
function scrollsVertically(node: Element): boolean {
  const overflow = getComputedStyle(node).overflowY;
  const scrolls = overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
  return scrolls && node.scrollHeight > node.clientHeight;
}

/** The element that scrolls the page; null when the app has locked it, as behind a drawer. */
function pageScroller(doc: Document): HTMLElement | null {
  // The page takes the overflow of the body when the root has none of its own.
  const ofRoot = getComputedStyle(doc.documentElement).overflowY;
  const overflow = ofRoot === 'visible' ? getComputedStyle(doc.body).overflowY : ofRoot;
  const isLocked = overflow === 'hidden' || overflow === 'clip';
  return isLocked ? null : (doc.scrollingElement as HTMLElement | null);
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
