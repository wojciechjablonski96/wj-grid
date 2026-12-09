import { computed, signal } from '@angular/core';
import { NO_HEADER_PLAN } from '../../core/logic/column-groups';
import { cellFocusAt } from '../../core/logic/grid-navigation';
import { GridFocus } from './grid-focus';

/** The grid context, named through the constructor: a feature spec does not import grid/. */
type Context = ConstructorParameters<typeof GridFocus<unknown>>[0];

/**
 * A host with a header row and two data rows of two columns; the cell at row 1, column 1 holds
 * two buttons. Only the context members `GridFocus` reads.
 */
function setUp() {
  const host = document.createElement('div');
  host.tabIndex = -1;
  const cells = new Map<string, HTMLElement>();
  for (let row = 0; row <= 2; row++) {
    for (let column = 0; column <= 1; column++) {
      const cell = document.createElement('div');
      cell.setAttribute('data-wj-grid-cell', '');
      cell.dataset['row'] = String(row);
      cell.dataset['col'] = String(column);
      cell.tabIndex = -1;
      host.append(cell);
      cells.set(`${row},${column}`, cell);
    }
  }
  const widgetCell = cells.get('1,1')!;
  const first = document.createElement('button');
  const second = document.createElement('button');
  widgetCell.append(first, second);
  const outside = document.createElement('button');
  document.body.append(host, outside);

  const rowKeys = signal<readonly unknown[]>(['a', 'b']);
  const sectionKeys = computed(() => ({ top: [], data: rowKeys(), bottom: [] }));
  const ids = ['name', 'role'];
  const destroyCallbacks: (() => void)[] = [];
  const gesture = { onFocusLeft: vi.fn() };
  const state = signal<'error' | 'rows' | 'loading' | 'empty'>('rows');
  const stuckRows = new Set<number>([0]);
  const grid = {
    host,
    state,
    injector: { get: () => ({ onDestroy: (fn: () => void) => destroyCallbacks.push(fn) }) },
    rowKeys: sectionKeys,
    columnModel: { resolved: () => ids.map((id) => ({ id })), headerPlan: () => NO_HEADER_PLAN },
    activeAt: ({ row, column }: { row: number; column: number }) =>
      cellFocusAt(row, column, sectionKeys(), ids, 'navigation'),
    cellAt: (row: number, column: number) => cells.get(`${row},${column}`) ?? null,
    headerCellOf: () => null,
    groupCellAt: () => null,
    ownCell: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-wj-grid-cell]') : null,
    ownFocusTarget: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-wj-grid-cell]') : null,
    gestures: { tooltipSuppressed: () => false, current: () => gesture },
    cellTooltip: { tooltipTarget: () => null, showTooltip: vi.fn(), hideIfOpen: vi.fn() },
    inStuckRow: (row: number) => stuckRows.has(row),
    isRtl: () => false,
    pageTarget: (row: number) => row,
  } as unknown as Context;
  const focus = new GridFocus(grid);
  host.addEventListener('focusin', (event) => focus.onFocusIn(event));
  host.addEventListener('focusout', (event) => focus.onFocusOut(event));

  return {
    host,
    outside,
    focus,
    rowKeys,
    state,
    stuckRows,
    gesture,
    first,
    second,
    widgetCell,
    cell: (row: number, column: number) => cells.get(`${row},${column}`)!,
    destroy: () => destroyCallbacks.forEach((fn) => fn()),
    key: (target: HTMLElement, key: string, shiftKey = false, ctrlKey = false) => {
      const event = new KeyboardEvent('keydown', {
        key,
        shiftKey,
        ctrlKey,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      return event;
    },
  };
}

describe('GridFocus', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    t = setUp();
  });

  afterEach(() => {
    t.destroy();
    t.host.remove();
    t.outside.remove();
  });

  describe('active', () => {
    it('starts on the first data row, first column', () => {
      expect(t.focus.active()).toMatchObject({
        row: 1,
        column: 0,
        rowKey: 'a',
        mode: 'navigation',
      });
    });

    it('follows its row by key when the rows change', () => {
      t.focus.activate({ row: 2, column: 1 });
      t.rowKeys.set(['b', 'a']);

      expect(t.focus.active()).toMatchObject({ row: 1, column: 1, rowKey: 'b' });
    });

    it('goes from the header to the first data row when rows arrive, until the user moved', () => {
      t.rowKeys.set([]);
      expect(t.focus.active()).toMatchObject({ row: 0 });

      t.rowKeys.set(['a']);
      expect(t.focus.active()).toMatchObject({ row: 1 });
    });

    it('stays on the header once the user moved there', () => {
      t.focus.activate({ row: 0, column: 1 }, { moved: true });
      t.rowKeys.set(['c', 'd']);

      expect(t.focus.active()).toMatchObject({ row: 0, column: 1 });
    });
  });

  describe('sync()', () => {
    it('moves DOM focus to the active cell only while the grid holds focus', () => {
      t.focus.activate({ row: 2, column: 0 });
      t.focus.sync();
      expect(document.activeElement).not.toBe(t.cell(2, 0));

      t.focus.activate({ row: 2, column: 0 }, { claimFocus: true });
      t.focus.sync();
      expect(document.activeElement).toBe(t.cell(2, 0));
      expect(t.focus.holds()).toBe(true);
    });

    it('takes focus back after reclaim()', () => {
      t.focus.reclaim();
      t.focus.sync();

      expect(document.activeElement).toBe(t.cell(1, 0));
    });

    it('never takes focus back from elsewhere on the page', () => {
      t.cell(1, 0).focus();
      t.outside.focus();
      t.focus.sync();

      expect(document.activeElement).toBe(t.outside);
      expect(t.focus.holds()).toBe(false);
    });

    it('reveals the cell once, as the last activate asked', () => {
      const reveal = vi.spyOn(t.cell(2, 1), 'scrollIntoView');
      t.focus.activate({ row: 2, column: 1 }, { reveal: 'nearest' });
      t.focus.sync();
      t.focus.sync();

      expect(reveal).toHaveBeenCalledTimes(1);
      expect(reveal).toHaveBeenCalledWith({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'instant',
      });
    });

    it("reveals 'bottom' by showing the end of the data first", () => {
      const scroll = vi.spyOn(t.host, 'scrollTo');
      t.focus.activate({ row: 2, column: 1 }, { reveal: 'bottom' });
      t.focus.sync();

      expect(scroll).toHaveBeenCalledWith({ top: t.host.scrollHeight, behavior: 'instant' });
    });

    it('puts the block scroll back after revealing a cell in a stuck row (#270, D9)', () => {
      t.stuckRows.add(2);
      const calls: string[] = [];
      vi.spyOn(t.cell(2, 1), 'scrollIntoView').mockImplementation(() => calls.push('cell'));
      vi.spyOn(t.host, 'scrollTo').mockImplementation(() => calls.push('host'));
      t.focus.activate({ row: 2, column: 1 }, { reveal: 'nearest' });
      t.focus.sync();

      expect(calls).toEqual(['cell', 'host']);
    });

    it('leaves the block scroll alone after revealing a cell in a scrolling row', () => {
      const scroll = vi.spyOn(t.host, 'scrollTo');
      t.focus.activate({ row: 2, column: 1 }, { reveal: 'nearest' });
      t.focus.sync();

      expect(scroll).not.toHaveBeenCalled();
    });

    it('keeps a pending reveal when a later activate leaves reveal out', () => {
      const reveal = vi.spyOn(t.cell(2, 1), 'scrollIntoView');
      t.focus.activate({ row: 2, column: 0 }, { reveal: 'nearest' });
      t.focus.activate({ row: 2, column: 1 });
      t.focus.sync();

      expect(reveal).toHaveBeenCalledTimes(1);
    });
  });

  describe('interaction mode', () => {
    beforeEach(() => {
      t.focus.observeWidgets();
    });

    it('parks the widgets in cells: out of the Tab order', () => {
      expect(t.first.tabIndex).toBe(-1);
      expect(t.second.tabIndex).toBe(-1);
    });

    it('openCellAt() gives the widgets their Tab order back and closeCell() parks them', () => {
      t.focus.openCellAt(t.widgetCell);
      expect(t.focus.active()).toMatchObject({ row: 1, column: 1, mode: 'interaction' });
      expect(t.first.hasAttribute('tabindex')).toBe(false);

      t.focus.closeCell();
      expect(t.focus.active()).toMatchObject({ row: 1, column: 1, mode: 'navigation' });
      expect(t.first.tabIndex).toBe(-1);
    });

    it('focusing a widget opens its cell', () => {
      t.first.focus();

      expect(t.focus.active()).toMatchObject({ row: 1, column: 1, mode: 'interaction' });
    });

    it('Tab and Shift+Tab cycle the widgets of the open cell, wrapping', () => {
      t.first.focus();

      t.focus.onInteractionKey(t.key(t.first, 'Tab'), t.widgetCell);
      expect(document.activeElement).toBe(t.second);

      t.focus.onInteractionKey(t.key(t.second, 'Tab'), t.widgetCell);
      expect(document.activeElement).toBe(t.first);

      t.focus.onInteractionKey(t.key(t.first, 'Tab', true), t.widgetCell);
      expect(document.activeElement).toBe(t.second);
    });

    it('Escape closes the cell and focuses it', () => {
      t.first.focus();
      const escape = t.key(t.first, 'Escape');
      t.focus.onInteractionKey(escape, t.widgetCell);

      expect(escape.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(t.widgetCell);
      expect(t.focus.active()).toMatchObject({ mode: 'navigation' });
    });

    it('ignores keys from a cell that is not the open one', () => {
      t.first.focus();
      const tab = t.key(t.cell(2, 0), 'Tab');
      t.focus.onInteractionKey(tab, t.cell(2, 0));

      expect(tab.defaultPrevented).toBe(false);
    });

    it('closes the cell when focus leaves it, after a microtask', async () => {
      t.first.focus();
      t.cell(2, 0).focus();
      await Promise.resolve();

      expect(t.focus.active()).toMatchObject({ row: 2, column: 0, mode: 'navigation' });
      expect(t.first.tabIndex).toBe(-1);
    });
  });

  describe('focus leaving the grid', () => {
    it('clears "holds focus" once focus is outside, after a microtask', async () => {
      t.cell(1, 0).focus();
      expect(t.focus.holds()).toBe(true);

      t.outside.focus();
      expect(t.focus.holds()).toBe(true);
      await Promise.resolve();
      expect(t.focus.holds()).toBe(false);
    });

    it('keeps holding focus when the focused element was removed, so sync() recovers it', async () => {
      t.cell(2, 0).focus();
      t.cell(2, 0).remove();
      await Promise.resolve();

      expect(t.focus.holds()).toBe(true);
    });

    it('tells the running gesture where focus went, after a microtask', async () => {
      t.cell(0, 0).focus();
      t.cell(1, 0).focus();
      expect(t.gesture.onFocusLeft).not.toHaveBeenCalled();

      await Promise.resolve();

      expect(t.gesture.onFocusLeft).toHaveBeenCalledWith(t.cell(1, 0), true);
    });
  });
});

describe('GridFocus: reveal (#270, D9)', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    t = setUp();
  });

  afterEach(() => {
    t.destroy();
    t.host.remove();
    t.outside.remove();
  });

  describe('Ctrl+End', () => {
    it("asks for the 'bottom' reveal while the rows are shown", () => {
      const scroll = vi.spyOn(t.host, 'scrollTo');
      t.focus.onKey(t.key(t.cell(1, 0), 'End', false, true));
      t.focus.sync();

      expect(scroll).toHaveBeenCalledWith({ top: t.host.scrollHeight, behavior: 'instant' });
    });

    it('asks for the nearest reveal when a state slot replaces the rows', () => {
      t.state.set('empty');
      const scroll = vi.spyOn(t.host, 'scrollTo');
      t.focus.onKey(t.key(t.cell(1, 0), 'End', false, true));
      t.focus.sync();

      expect(scroll).not.toHaveBeenCalledWith(
        expect.objectContaining({ top: t.host.scrollHeight }),
      );
    });
  });

  describe('widgets in a stuck row (#270, D9)', () => {
    beforeEach(() => {
      t.focus.observeWidgets();
      t.stuckRows.add(1);
      t.focus.activate({ row: 1, column: 1 });
    });

    it('Enter focuses the first widget without the browser scroll', () => {
      const focus = vi.spyOn(t.first, 'focus');
      t.focus.onKey(t.key(t.widgetCell, 'Enter'));

      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(document.activeElement).toBe(t.first);
    });

    it('Tab focuses the next widget without the browser scroll', () => {
      t.first.focus();
      const focus = vi.spyOn(t.second, 'focus');
      t.focus.onInteractionKey(t.key(t.first, 'Tab'), t.widgetCell);

      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });
  });
});
