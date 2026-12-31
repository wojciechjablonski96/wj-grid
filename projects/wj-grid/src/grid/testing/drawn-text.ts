/* Where a text is drawn, for its order and its side. */

/** The box of the text `part` where it is drawn. */
export function boxOf(element: Element, part: string): DOMRect {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const start = walker.currentNode.textContent!.indexOf(part);
    if (start >= 0) {
      const range = document.createRange();
      range.setStart(walker.currentNode, start);
      range.setEnd(walker.currentNode, start + part.length);
      return range.getBoundingClientRect();
    }
  }
  throw new Error(`No "${part}" in "${element.textContent}"`);
}

/** `first` is drawn at the left of `second`. */
export function isLeftOf(element: Element, first: string, second: string): boolean {
  return boxOf(element, first).left < boxOf(element, second).left;
}
