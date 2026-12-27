/*
 * A grid may be inside shadow roots. From outside, what is in one looks like its host: that is what
 * `document.activeElement` gives, and the target of an event heard on the document.
 */

/** The element with the focus, as `node` sees it: also when both are in the same shadow root. */
export function focusedFrom(node: Element): Element | null {
  const root = node.getRootNode() as Partial<DocumentOrShadowRoot>;
  return root.activeElement ?? node.ownerDocument.activeElement;
}

/** Whether an event happened in `element`, wherever it is heard. */
export function isFrom(event: Event, element: Element | null | undefined): boolean {
  return !!element && event.composedPath().includes(element);
}

/** Hears every box that scrolls around `node` or beside it: a scroll does not leave a shadow root. */
export function listenToScrolls(
  node: Element,
  onScroll: (event: Event) => void,
  signal: AbortSignal,
): void {
  for (const root of rootsOf(node)) {
    root.addEventListener('scroll', onScroll, { capture: true, passive: true, signal });
  }
}

/** The shadow roots a node is in, from the inside out, then its document. */
function rootsOf(node: Element): readonly Node[] {
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? [root, ...rootsOf(root.host)] : [node.ownerDocument];
}
