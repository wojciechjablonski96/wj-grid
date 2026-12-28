import { ElementRef } from '@angular/core';
import type { TooltipText } from '../../core/contracts/tooltip-port';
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
  // A header: its text in `.header-text`, its tooltip text from the model (#451).
  const header = document.createElement('div');
  header.dataset['col'] = '1';
  header.setAttribute('role', 'columnheader');
  const headerText = document.createElement('span');
  headerText.className = 'header-text';
  headerText.style.cssText = 'display: block; white-space: nowrap; overflow: hidden';
  headerText.textContent = 'Q1';
  header.append(headerText);
  host.append(cell, header);
  let text: TooltipText = { header: 'Q1', description: null };
  const tip = document.createElement('div');
  tip.setAttribute('popover', 'manual');
  document.body.append(host, tip);

  let menuOpen = false;
  const grid = {
    host,
    tooltip: () => new ElementRef(tip),
    ownFocusTarget: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-col]') : null,
    columnModel: { resolved: () => [{}] },
    isRtl: () => false,
    menuStatus: { isOpen: () => menuOpen, close: () => (menuOpen = false) },
    gestures: { tooltipSuppressed: () => false },
    headerText: (target: HTMLElement) => (target === header ? text : null),
  } as unknown as Context;
  const tooltip = new CellTooltip(grid);
  host.addEventListener('pointerover', (event) => tooltip.onPointerOver(event));
  host.addEventListener('pointerout', (event) => tooltip.onPointerOut(event));

  return {
    host,
    cell,
    header,
    headerText,
    describe: (next: TooltipText) => (text = next),
    tip,
    tooltip,
    open: () => tip.matches(':popover-open'),
    openMenu: () => (menuOpen = true),
    menuClose: () => (menuOpen = false),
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

    it('never shows for a card, however long its text (#328, D11)', () => {
      t.cell.dataset['wjGridCard'] = '';
      t.pointerOver();
      vi.advanceTimersByTime(500);

      expect(t.open()).toBe(false);
    });

    it('says on a card why it cannot be selected (#785, D9)', () => {
      t.cell.dataset['wjGridCard'] = '';
      t.cell.dataset['wjGridProblem'] = 'Not all the rows are loaded';
      t.pointerOver();
      vi.advanceTimersByTime(500);

      expect(t.open()).toBe(true);
      expect(t.tip.textContent).toContain('Not all the rows are loaded');
    });

    it('does not show when the pointer leaves before the delay', () => {
      t.pointerOver();
      t.pointerOut();
      vi.advanceTimersByTime(1000);

      expect(t.open()).toBe(false);
    });

    it('does not show for a cell taken out of the page meanwhile (#547)', () => {
      t.pointerOver();
      t.cell.remove();
      vi.advanceTimersByTime(1000);

      expect(t.open()).toBe(false);
    });

    it('drops a pending show when the pointer is on a cell that needs no tooltip (#547)', () => {
      // No pointerout: a cell that is replaced under the pointer sends none.
      t.pointerOver();
      t.header.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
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
      t.tooltip.showTooltip(t.cell, 'focus');

      expect(t.open()).toBe(true);
    });

    it('does not show while a header menu is open', () => {
      t.openMenu();
      t.tooltip.showTooltip(t.cell, 'focus');

      expect(t.open()).toBe(false);
    });
  });

  describe('hideIfOpen()', () => {
    it('closes an open tooltip', () => {
      t.tooltip.showTooltip(t.cell, 'focus');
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
      t.tooltip.showTooltip(t.cell, 'focus');
      t.tip.style.top = '';
      t.tooltip.onScroll();

      expect(t.open()).toBe(true);
      expect(t.tip.style.top).not.toBe('');
    });

    it('closes a tooltip opened by focus once its cell is out of view', () => {
      t.tooltip.showTooltip(t.cell, 'focus');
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

  describe('header descriptions (#451, D5 and D6)', () => {
    const lines = () =>
      [...t.tip.querySelectorAll('.tooltip-line')].map((line) => line.textContent);

    it('shows nothing on a header that fits and has no description', () => {
      expect(t.tooltip.tooltipTarget(t.header)).toBeNull();
    });

    it('shows the full header on a header that is cut off, from the model', () => {
      t.headerText.style.width = '0.5rem';
      t.headerText.textContent = 'A rendered text, not the model';
      t.describe({ header: 'Quarter one', description: null });

      t.tooltip.showTooltip(t.tooltip.tooltipTarget(t.header)!, 'focus');

      expect(t.tip.textContent).toBe('Quarter one');
      expect(lines()).toEqual(['Quarter one']);
    });

    it('shows the description on a header that fits', () => {
      t.describe({ header: 'Q1', description: 'January to March' });

      expect(t.tooltip.tooltipTarget(t.header)).toBe(t.header);
      t.tooltip.showTooltip(t.header, 'focus');

      expect(t.tip.textContent).toBe('January to March');
    });

    it('shows the header, then the description, on a header cut off and described', () => {
      t.headerText.style.width = '0.5rem';
      t.headerText.textContent = 'First quarter';
      t.describe({ header: 'First quarter', description: '<b>January</b> to March' });

      t.tooltip.showTooltip(t.tooltip.tooltipTarget(t.header)!, 'pointer');

      expect(lines()).toEqual(['First quarter', '<b>January</b> to March']);
      expect(t.tip.querySelector('b')).toBeNull();
    });

    it('shows the header, then the description, where a short text stands for it (#296)', () => {
      t.describe({ header: 'Tuesday', description: 'Market day', isShortened: true });

      expect(t.tooltip.tooltipTarget(t.header)).toBe(t.header);
      t.tooltip.showTooltip(t.header, 'focus');

      expect(lines()).toEqual(['Tuesday', 'Market day']);
    });

    it('is still one popover, closed by Escape and held back by an open menu', () => {
      t.describe({ header: 'Q1', description: 'January to March' });
      t.openMenu();
      t.tooltip.showTooltip(t.header, 'focus');
      expect(t.open()).toBe(false);

      t.menuClose();
      t.tooltip.showTooltip(t.header, 'focus');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

      expect(t.open()).toBe(false);
    });
  });
});
