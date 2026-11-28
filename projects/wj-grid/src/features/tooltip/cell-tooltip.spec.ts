import { ElementRef } from '@angular/core';
import { CellTooltip } from './cell-tooltip';

/** The grid context, named through the constructor: a feature spec does not import grid/. */
type Context = ConstructorParameters<typeof CellTooltip<unknown>>[0];

/** The context members `CellTooltip` reads, with a menu that tests can open. */
function setUp() {
  const host = document.createElement('div');
  host.style.cssText =
    'position: fixed; top: 0; left: 0; width: 20rem; height: 5rem; overflow: hidden';
  const cell = document.createElement('div');
  cell.dataset['col'] = '0';
  cell.setAttribute('role', 'gridcell');
  cell.style.cssText =
    'width: 3rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis';
  cell.textContent = 'A text far too long for its cell';
  host.append(cell);
  const tip = document.createElement('div');
  tip.setAttribute('popover', 'manual');
  document.body.append(host, tip);

  let menuOpen = false;
  const grid = {
    host,
    tooltip: () => new ElementRef(tip),
    ownCell: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-col]') : null,
    resolved: () => [{}],
    isRtl: () => false,
    menuStatus: { isOpen: () => menuOpen, close: () => (menuOpen = false) },
    resizing: { draft: () => null },
    moving: { moveMode: null },
    drag: { columnDrag: () => null },
  } as unknown as Context;
  const tooltip = new CellTooltip(grid);
  host.addEventListener('pointerover', (e) => tooltip.onPointerOver(e));
  host.addEventListener('pointerout', (e) => tooltip.onPointerOut(e));

  return {
    host,
    cell,
    tip,
    tooltip,
    open: () => tip.matches(':popover-open'),
    openMenu: () => (menuOpen = true),
    pointerOver: () => cell.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })),
    pointerOut: () =>
      cell.dispatchEvent(
        new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
      ),
  };
}

describe('CellTooltip', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    t = setUp();
  });

  afterEach(() => {
    t.tooltip.hideTooltip();
    t.host.remove();
    t.tip.remove();
    vi.useRealTimers();
  });

  describe('show and hide timing', () => {
    it('shows the full text once the pointer has rested on a truncated cell for 500 ms', () => {
      t.pointerOver();
      vi.advanceTimersByTime(499);
      expect(t.open()).toBe(false);

      vi.advanceTimersByTime(1);
      expect(t.open()).toBe(true);
      expect(t.tip.textContent).toBe('A text far too long for its cell');
    });

    it('does not show when the pointer leaves before the delay', () => {
      t.pointerOver();
      t.pointerOut();
      vi.advanceTimersByTime(1000);

      expect(t.open()).toBe(false);
    });

    it('hides 300 ms after the pointer leaves, so the pointer can reach the tooltip', () => {
      t.pointerOver();
      vi.advanceTimersByTime(500);
      t.pointerOut();
      vi.advanceTimersByTime(299);
      expect(t.open()).toBe(true);

      vi.advanceTimersByTime(1);
      expect(t.open()).toBe(false);
    });

    it('shows at once on focus', () => {
      t.tooltip.showTooltip(t.cell, true);

      expect(t.open()).toBe(true);
    });

    it('does not show while a header menu is open (#265)', () => {
      t.openMenu();
      t.tooltip.showTooltip(t.cell, true);

      expect(t.open()).toBe(false);
    });
  });

  describe('hideIfOpen()', () => {
    it('closes an open tooltip', () => {
      t.tooltip.showTooltip(t.cell, true);
      t.tooltip.hideIfOpen();

      expect(t.open()).toBe(false);
    });

    it('does nothing when no tooltip is open', () => {
      expect(() => t.tooltip.hideIfOpen()).not.toThrow();
      expect(t.open()).toBe(false);
    });
  });

  describe('onScroll()', () => {
    it('drops a pending show', () => {
      t.pointerOver();
      t.tooltip.onScroll();
      vi.advanceTimersByTime(1000);

      expect(t.open()).toBe(false);
    });

    it('keeps a tooltip opened by focus on its cell while the cell is in view', () => {
      t.tooltip.showTooltip(t.cell, true);
      t.tip.style.top = '';
      t.tooltip.onScroll();

      expect(t.open()).toBe(true);
      expect(t.tip.style.top).not.toBe('');
    });

    it('closes a tooltip opened by focus once its cell is out of view', () => {
      t.tooltip.showTooltip(t.cell, true);
      t.cell.style.marginTop = '10rem';
      t.tooltip.onScroll();

      expect(t.open()).toBe(false);
    });

    it('closes a tooltip opened by the pointer', () => {
      t.pointerOver();
      vi.advanceTimersByTime(500);
      t.tooltip.onScroll();

      expect(t.open()).toBe(false);
    });
  });
});
