/** On what follows the pointer, and glides from there to its place (#947, D3 and D6). */
export const LIFTED = 'wj-grid-lifted';

/** The elements of the grid that are seen away from their place, under the pointer. */
export class LiftedElements {
  private elements: ReadonlySet<HTMLElement> = new Set();

  /** These are lifted, and no others: a render can draw others for what is held. */
  moveTo(elements: ReadonlySet<HTMLElement>, translate: string): void {
    this.elements.forEach((element) => {
      if (!elements.has(element)) {
        putDown(element);
      }
    });
    elements.forEach((element) => {
      element.classList.add(LIFTED);
      element.style.translate = translate;
    });
    this.elements = elements;
  }

  /** Every element is at its place at once. */
  putDown(): void {
    this.elements.forEach(putDown);
    this.elements = new Set();
  }
}

function putDown(element: HTMLElement): void {
  element.classList.remove(LIFTED);
  element.style.translate = '';
}
