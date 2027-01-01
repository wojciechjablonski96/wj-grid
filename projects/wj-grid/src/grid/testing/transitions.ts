/**
 * Takes the transitions of the page to their end (#854), so a colour is read as it will stay and not
 * on its way. Animations go on: some have no end.
 */
export function finishTransitions(): void {
  for (const animation of document.getAnimations()) {
    if (animation instanceof CSSTransition) {
      animation.finish();
    }
  }
}

/** Takes the glides after a drag to their end (#947), so a row is seen where it is. */
export function finishGlides(): void {
  for (const animation of document.getAnimations()) {
    if (!(animation instanceof CSSTransition || animation instanceof CSSAnimation)) {
      animation.finish();
    }
  }
}
