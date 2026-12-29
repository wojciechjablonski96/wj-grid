import { ACTIVE_IN_STUCK_ROW, scrollToNearest } from './scroll-to-nearest';

describe('scrollToNearest (#789, D8)', () => {
  let host: HTMLElement;
  let element: HTMLElement;

  beforeEach(() => {
    host = document.createElement('div');
    element = document.createElement('div');
    host.append(element);
  });

  /** Scrolls, and tells whether the host had the class meanwhile. */
  function scroll(): boolean {
    let hadClass = false;
    const scrollIntoView = vi.spyOn(element, 'scrollIntoView').mockImplementation(() => {
      hadClass = host.classList.contains(ACTIVE_IN_STUCK_ROW);
    });
    scrollToNearest(host, element);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    });
    return hadClass;
  }

  it('scrolls with the padding of the host, which it takes away again', () => {
    host.classList.add(ACTIVE_IN_STUCK_ROW);
    expect(scroll()).toBe(false);
    expect(host.classList.contains(ACTIVE_IN_STUCK_ROW)).toBe(true);
  });

  it('leaves a host that has its padding as it is', () => {
    expect(scroll()).toBe(false);
    expect(host.classList.contains(ACTIVE_IN_STUCK_ROW)).toBe(false);
  });
});
