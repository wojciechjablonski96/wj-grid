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
