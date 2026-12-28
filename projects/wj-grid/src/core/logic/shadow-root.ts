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

/**
 * The topmost element at a point of the viewport, looking into the shadow roots that `nodes` are in:
 * a document gives only the host of the first one, and none sees into a closed one.
 */
export function topmostAt(x: number, y: number, nodes: readonly Element[]): Element | null {
  const roots = nodes.flatMap(rootsOf).filter(isShadowRoot);
  let element = nodes[0]?.ownerDocument.elementFromPoint(x, y) ?? null;
  let inner = roots.find((root) => root.host === element);
  while (inner) {
    element = inner.elementFromPoint(x, y);
    // The host itself, where nothing in its root is.
    const host: Element = inner.host;
    inner = element === host ? undefined : roots.find((root) => root.host === element);
  }
  return element;
}

/** The element around one: the host of its shadow root, for one at the top of it. */
export function parentAcrossRoots(element: Element): Element | null {
  const { parentNode } = element;
  return isShadowRoot(parentNode) ? parentNode.host : element.parentElement;
}

/** The shadow roots a node is in, from the inside out, then its document. */
function rootsOf(node: Element): readonly Node[] {
  const root = node.getRootNode();
  return isShadowRoot(root) ? [root, ...rootsOf(root.host)] : [node.ownerDocument];
}

/** `instanceof ShadowRoot` is false for one of another window, as in a frame the app draws into. */
function isShadowRoot(node: Node | null): node is ShadowRoot {
  return node?.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in node;
}
