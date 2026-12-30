/**
 * Keeps the click that may follow a drag from doing anything (#858, D7). A finger often gives none,
 * so this does not wait for a later one: the next press ends it. A click by a key passes.
 */
export function swallowNextClick(page: Document): void {
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  const swallow = (event: MouseEvent): void => {
    if (event.detail === 0) {
      return;
    }
    listeners.abort();
    event.preventDefault();
    event.stopPropagation();
  };
  page.addEventListener('click', swallow, options);
  page.addEventListener('pointerdown', () => listeners.abort(), options);
}
