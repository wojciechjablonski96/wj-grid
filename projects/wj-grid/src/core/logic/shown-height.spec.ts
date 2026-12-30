import { listScroller, scrollerSpan } from './shown-height';

/* What a drag in a list of columns scrolls (#858, D6). */

describe('listScroller', () => {
  /** A list in the boxes of these styles, the outermost first. */
  function listIn(...styles: readonly string[]): HTMLElement {
    const list = document.createElement('ul');
    const outermost = styles.reduceRight<HTMLElement>((inside, style) => {
      const box = document.createElement('div');
      box.style.cssText = style;
      box.append(inside);
      return box;
    }, list);
    list.style.cssText = 'height: 300px; margin: 0';
    document.body.append(outermost);
    onTestFinished(() => outermost.remove());
    return list;
  }

  /** Gives `element` a style until the test ends. */
  function lock(element: HTMLElement, overflow: string): void {
    const before = element.style.overflow;
    element.style.overflow = overflow;
    onTestFinished(() => {
      element.style.overflow = before;
    });
  }

  const SCROLLS = 'height: 100px; overflow: auto';

  it('is the nearest element that scrolls', () => {
    const list = listIn(SCROLLS, SCROLLS);
    expect(listScroller(list)).toBe(list.parentElement);
  });

  it('passes over what has nothing to scroll', () => {
    const list = listIn(SCROLLS, 'overflow: auto');
    expect(listScroller(list)).toBe(list.parentElement!.parentElement);
  });

  it('is found from a shadow root', () => {
    const box = listIn(SCROLLS).parentElement!;
    const host = document.createElement('div');
    const list = document.createElement('ul');
    list.style.height = '300px';
    host.attachShadow({ mode: 'open' }).append(list);
    box.replaceChildren(host);
    expect(listScroller(list)).toBe(box);
  });

  it('is found around the slot that shows the list', () => {
    const drawer = document.createElement('div');
    const box = document.createElement('div');
    box.style.cssText = SCROLLS;
    box.append(document.createElement('slot'));
    drawer.attachShadow({ mode: 'open' }).append(box);
    const list = listIn('');
    list.parentElement!.replaceWith(drawer);
    onTestFinished(() => drawer.remove());
    drawer.append(list);
    expect(listScroller(list)).toBe(box);
  });

  it('is nothing behind a fixed box, as a dialog or a drawer', () => {
    expect(listScroller(listIn(SCROLLS, 'position: fixed'))).toBeNull();
  });

  it('is a fixed box that scrolls', () => {
    const list = listIn(`position: fixed; ${SCROLLS}`);
    expect(listScroller(list)).toBe(list.parentElement);
  });

  it('is the page when nothing around the list scrolls', () => {
    expect(listScroller(listIn(''))).toBe(document.scrollingElement);
  });

  it.each(['hidden', 'clip'])('is nothing when the body is locked with %s', (overflow) => {
    lock(document.body, overflow);
    expect(listScroller(listIn(''))).toBeNull();
  });

  it('is nothing when the root is locked', () => {
    lock(document.documentElement, 'hidden');
    expect(listScroller(listIn(''))).toBeNull();
  });

  it('is shown as far as the viewport shows it', () => {
    const list = listIn(`position: fixed; top: -40px; ${SCROLLS}`);
    expect(scrollerSpan(listScroller(list), document)).toEqual({ top: 0, bottom: 60 });
    expect(scrollerSpan(null, document)).toEqual({ top: 0, bottom: window.innerHeight });
  });
});
