import { computed, signal, untracked } from '@angular/core';
import { NO_HEADER_PLAN } from '../../core/logic/column-groups';
import { type CellFocus, cardFocusAt, cellFocusAt } from '../../core/logic/grid-navigation';
import type { WjGridLayout } from '../../core/model/wj-grid-layout';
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
  const layout = signal<WjGridLayout>('table');
  /** The second column titles the card. */
  const home = { column: 1, columnId: 'role' };
  const stateCell = document.createElement('div');
  stateCell.tabIndex = -1;
  const stuckRows = new Set<number>([0]);
  const input = { isKey: false };
  const grid = {
    host,
    state,
    layout,
    homeColumn: signal(home),
    filterRow: signal(false),
    stateCell: () => (stateCell.isConnected ? stateCell : null),
    injector: { get: () => ({ onDestroy: (fn: () => void) => destroyCallbacks.push(fn) }) },
    rowKeys: sectionKeys,
    columnModel: { resolved: () => ids.map((id) => ({ id })), headerPlan: () => NO_HEADER_PLAN },
    activeAt: ({ row, column }: { row: number; column: number }): CellFocus =>
      layout() === 'cards'
        ? cardFocusAt(row, sectionKeys(), untracked(focus.active), home)
        : cellFocusAt(row, column, sectionKeys(), ids, 'navigation'),
    spanAt: (_: number, column: number) => ({ first: column, last: column }),
    cellAt: (row: number, column: number): HTMLElement | null => {
      const cell = cells.get(`${row},${layout() === 'cards' ? 0 : column}`);
      return cell?.isConnected ? cell : null;
    },
    headerCellOf: () => null,
    groupCellAt: () => null,
    filterCellOf: () => null,
    valueElement: (row: number, columnId: string) =>
      cells.get(`${row},0`)!.querySelector<HTMLElement>(`[data-value="${columnId}"]`),
    openDetails: signal(new Set()),
    hasOpenDetail: () => false,
    ownCell: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-wj-grid-cell]') : null,
    ownFocusTarget: (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-wj-grid-cell]') : null,
    gestures: { tooltipSuppressed: () => false, current: () => gesture },
    cellTooltip: { tooltipTarget: () => null, showTooltip: vi.fn(), hideIfOpen: vi.fn() },
    staysOpen: () => false,
    inStuckRow: (row: number) => stuckRows.has(row),
    isLastInputKey: () => input.isKey,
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
    layout,
    stateCell,
    stuckRows,
    input,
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

    it('asks for the focus ring when the last input was a key (#789, D3)', () => {
      const focus = vi.spyOn(t.cell(2, 0), 'focus');
      t.input.isKey = true;
      t.focus.activate({ row: 2, column: 0 }, { claimFocus: true });
      t.focus.sync();
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true, focusVisible: true });

      t.outside.focus();
      t.input.isKey = false;
      t.focus.activate({ row: 1, column: 0 }, { claimFocus: true });
      t.outside.blur();
      const other = vi.spyOn(t.cell(1, 0), 'focus');
      t.focus.sync();
      expect(other).toHaveBeenLastCalledWith({ preventScroll: true });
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

    it('takes the focus back from a widget that is removed, without a render (#789, D7)', async () => {
      t.first.focus();
      t.first.remove();
      await Promise.resolve();
      await Promise.resolve();

      expect(document.activeElement).toBe(t.widgetCell);
      expect(t.focus.active()).toMatchObject({ mode: 'navigation' });
    });

    it('leaves the focus elsewhere on the page when a widget is removed', async () => {
      t.first.focus();
      t.outside.focus();
      t.first.remove();
      await Promise.resolve();
      await Promise.resolve();

      expect(document.activeElement).toBe(t.outside);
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
});

describe('GridFocus: focus leaving the grid', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    t = setUp();
  });

  afterEach(() => {
    t.destroy();
    t.host.remove();
    t.outside.remove();
  });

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
});

describe('GridFocus: stuck rows', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    t = setUp();
  });

  afterEach(() => {
    t.destroy();
    t.host.remove();
    t.outside.remove();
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

  describe('from a stuck row to the data (#789, D8)', () => {
    /** The elements that `sync()` scrolls to, in order. */
    function spyOnScrolls(): Element[] {
      const shown: Element[] = [];
      for (const element of [t.cell(2, 0), t.widgetCell, t.second]) {
        vi.spyOn(element, 'scrollIntoView').mockImplementation(() => shown.push(element));
      }
      return shown;
    }

    beforeEach(() => t.focus.activate({ row: 0, column: 0 }, { moved: true }));

    it('tells whether the active cell is in a stuck row', () => {
      expect(t.focus.isInStuckRow()).toBe(true);
      t.focus.activate({ row: 2, column: 0 });
      expect(t.focus.isInStuckRow()).toBe(false);
    });

    it('shows a cell that gets the focus, once', () => {
      const shown = spyOnScrolls();
      t.cell(2, 0).focus();
      t.focus.sync();
      t.focus.sync();
      expect(shown).toEqual([t.cell(2, 0)]);
    });

    it('shows the widget that gets the focus, not its whole cell', () => {
      const shown = spyOnScrolls();
      t.second.focus();
      t.focus.sync();
      expect(shown).toEqual([t.second]);
    });

    it('shows the cell when the widget is gone by then', () => {
      const shown = spyOnScrolls();
      t.second.focus();
      t.second.remove();
      t.focus.sync();
      expect(shown).toEqual([t.widgetCell]);
    });

    it('does not scroll to a cell that is pressed, until the focus goes elsewhere', () => {
      const shown = spyOnScrolls();
      const press = (): void => t.focus.onMouseDown({ target: t.second } as unknown as MouseEvent);
      press();
      t.second.focus();
      t.focus.sync();
      expect(shown).toEqual([]);

      t.focus.activate({ row: 0, column: 0 });
      t.cell(0, 0).focus();
      t.focus.sync();
      shown.length = 0;
      t.second.focus();
      t.focus.sync();
      expect(shown).toEqual([t.second]);
    });

    it('leaves alone a focus that goes from a data cell to another', () => {
      t.focus.activate({ row: 1, column: 0 });
      const shown = spyOnScrolls();
      t.cell(2, 0).focus();
      t.focus.sync();
      expect(shown).toEqual([]);
    });
  });
});

describe('GridFocus: cards (#328, D8 to D10)', () => {
  let t: ReturnType<typeof setUp>;

  beforeEach(() => {
    t = setUp();
    t.layout.set('cards');
  });

  afterEach(() => {
    t.destroy();
    t.host.remove();
    t.outside.remove();
  });

  /** As the grid renders it: the state cell in place of the cards, or the cards again. */
  function show(state: 'error' | 'rows' | 'loading' | 'empty'): void {
    const cards = [t.cell(1, 0), t.cell(2, 0)];
    t.state.set(state);
    if (state === 'rows') {
      t.stateCell.remove();
      t.host.append(...cards);
    } else {
      cards.forEach((card) => card.remove());
      t.host.append(t.stateCell);
    }
    t.focus.sync();
  }

  it('reveals one value of a card taller than the grid (#882, D7)', () => {
    const card = t.cell(1, 0);
    card.innerHTML = '<div style="height: 500px"></div><div data-value="role">Nurse</div>';
    t.host.style.cssText = 'height: 100px; overflow: auto';
    const value = card.querySelector('[data-value]')!;

    t.focus.activate({ row: 1, column: 1 }, { reveal: 'nearest', revealedColumn: 'role' });
    t.focus.sync();
    const shown = value.getBoundingClientRect();
    expect(shown.bottom).toBeLessThanOrEqual(t.host.getBoundingClientRect().bottom + 1);

    // The next key shows the card again.
    t.focus.activate({ row: 1, column: 1 }, { reveal: 'nearest' });
    t.host.scrollTop = 0;
    t.focus.sync();
    expect(t.host.scrollTop).toBe(0);
  });

  it('starts on the first card, on the column that titles it', () => {
    expect(t.focus.active()).toMatchObject({ row: 1, column: 1, columnId: 'role' });
  });

  it('keeps the table column across cards and back in the table', () => {
    t.layout.set('table');
    t.focus.activate({ row: 1, column: 0 }, { moved: true });
    t.layout.set('cards');
    t.focus.onKey(t.key(t.cell(1, 0), 'ArrowDown'));
    expect(t.focus.active()).toMatchObject({ row: 2, columnId: 'name' });

    t.layout.set('table');
    expect(t.focus.active()).toMatchObject({ row: 2, column: 0, columnId: 'name' });
  });

  it.each(['ArrowLeft', 'ArrowRight', 'Home', 'End'])('%s moves nothing', (name) => {
    const event = t.key(t.cell(1, 0), name);
    t.focus.onKey(event);

    expect(event.defaultPrevented).toBe(true);
    expect(t.focus.active()).toMatchObject({ row: 1, columnId: 'role' });
  });

  it.each([
    ['ArrowUp', false],
    ['Home', true],
  ])('%s never goes above the first card', (name, ctrl) => {
    t.focus.onKey(t.key(t.cell(1, 0), name, false, ctrl));
    expect(t.focus.active()).toMatchObject({ row: 1 });
  });

  it('takes a click on the active card as no move', () => {
    const before = t.focus.active();
    t.cell(1, 0).focus();
    expect(t.focus.active()).toBe(before);
  });

  it('gives the state cell as the target while there are no cards', () => {
    show('loading');
    expect(t.focus.focusTarget()).toBe(t.stateCell);
    show('rows');
    expect(t.focus.focusTarget()).toBe(t.cell(1, 0));
  });

  it('moves focus to the state cell when the cards go, and back when they return', () => {
    t.cell(2, 0).focus();
    show('error');
    expect(document.activeElement).toBe(t.stateCell);

    const reveal = vi.spyOn(t.cell(2, 0), 'scrollIntoView');
    show('rows');
    expect(document.activeElement).toBe(t.cell(2, 0));
    expect(reveal).toHaveBeenCalledOnce();
  });

  it('leaves focus outside the grid alone', () => {
    t.outside.focus();
    show('error');
    show('rows');
    expect(document.activeElement).toBe(t.outside);
  });

  it('closes an open card, back in navigation mode', () => {
    t.focus.observeWidgets();
    t.cell(1, 0).append(t.first);
    t.first.focus();
    expect(t.focus.active()).toMatchObject({ mode: 'interaction' });

    show('error');
    expect(t.focus.active()).toMatchObject({ row: 1, mode: 'navigation' });
  });

  it('holds focus on the state cell, passed on from the host, until focus leaves', async () => {
    show('empty');
    t.host.focus();
    await Promise.resolve();
    expect(document.activeElement).toBe(t.stateCell);
    expect(t.focus.holds()).toBe(true);

    t.outside.focus();
    await Promise.resolve();
    expect(t.focus.holds()).toBe(false);
  });

  it('goes to the first card when other rows arrive, else to the same card', () => {
    t.focus.activate({ row: 2, column: 0 }, { moved: true });
    t.rowKeys.set([]);
    expect(t.focus.active()).toMatchObject({ row: 2, rowKey: 'b' });
    t.rowKeys.set(['a', 'b']);
    expect(t.focus.active()).toMatchObject({ row: 2 });

    t.rowKeys.set([]);
    t.focus.active();
    t.rowKeys.set(['c', 'd']);
    expect(t.focus.active()).toMatchObject({ row: 1, rowKey: 'c' });
  });
});
