import type { KeyHandler, KeyOutcome } from '../core/contracts/key-handler';
import type { ActiveCell, GridMode } from '../core/logic/grid-navigation';
import { KeyRouter } from './key-router';

/** A handler that records its name when asked and answers `outcome`. */
function handler(name: string, calls: string[], outcome: KeyOutcome = 'pass'): KeyHandler {
  return {
    onKey: vi.fn(() => {
      calls.push(name);
      return outcome;
    }),
  };
}

/**
 * A grid with one cell holding a button, and a router over stub handlers. `outcomes` sets what
 * each handler answers; `gesture` makes a gesture run; `mode` is the active cell's mode.
 */
function setUp(
  options: {
    outcomes?: Partial<
      Record<
        | 'menu'
        | 'editing'
        | 'cellMenu'
        | 'rowMoving'
        | 'treeToggle'
        | 'resizing'
        | 'gapRows'
        | 'rowGrouping'
        | 'collapsing'
        | 'sorting'
        | 'fill'
        | 'clipboard'
        | 'rowMarks'
        | 'cells'
        | 'selection'
        | 'focus',
        KeyOutcome
      >
    >;
    gesture?: boolean;
    mode?: GridMode;
    active?: boolean;
    editing?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const host = document.createElement('div');
  const cell = document.createElement('div');
  cell.setAttribute('role', 'gridcell');
  const widget = document.createElement('button');
  cell.append(widget);
  host.append(cell);
  const outside = document.createElement('span');
  host.append(outside);

  const active: ActiveCell = {
    kind: 'cell',
    row: 1,
    column: 0,
    rowKey: 'a',
    columnId: 'name',
    place: { section: 'data', index: 0 },
    mode: options.mode ?? 'navigation',
  };
  const gesture = handler('gesture', calls);
  const focus = {
    ...handler('focus', calls, options.outcomes?.focus),
    active: () => (options.active === false ? null : active),
    onInteractionKey: vi.fn(() => calls.push('interaction')),
  };
  const router = new KeyRouter({
    ownFocusTarget: (target) =>
      target instanceof Element ? target.closest<HTMLElement>('[role=gridcell]') : null,
    gestures: { current: () => (options.gesture ? gesture : null) },
    focus,
    headerMenu: handler('menu', calls, options.outcomes?.menu),
    cellMenu: handler('cellMenu', calls, options.outcomes?.cellMenu),
    rowMoving: handler('rowMoving', calls, options.outcomes?.rowMoving),
    treeToggle: handler('treeToggle', calls, options.outcomes?.treeToggle),
    rowDetailToggle: handler('rowDetail', calls),
    notes: handler('notes', calls),
    editing: {
      ...handler('editing', calls, options.outcomes?.editing),
      edited: () => (options.editing ? {} : null),
      onFieldKey: () => calls.push('field'),
    },
    resizing: handler('resizing', calls, options.outcomes?.resizing),
    gapRows: handler('gapRows', calls, options.outcomes?.gapRows),
    rowGrouping: handler('rowGrouping', calls, options.outcomes?.rowGrouping),
    collapsing: handler('collapsing', calls, options.outcomes?.collapsing),
    sorting: handler('sorting', calls, options.outcomes?.sorting),
    rowEditing: handler('rowEditing', calls),
    history: handler('history', calls),
    cellClear: handler('clear', calls),
    cellFill: handler('fill', calls, options.outcomes?.fill),
    clipboard: handler('clipboard', calls, options.outcomes?.clipboard),
    rowMarks: handler('rowMarks', calls, options.outcomes?.rowMarks),
    cellSelection: handler('cells', calls, options.outcomes?.cells),
    selection: handler('selection', calls, options.outcomes?.selection),
  });
  host.addEventListener('keydown', (event) => router.route(event));

  /** Dispatches a keydown on `target` (the cell by default) and returns it. */
  const press = (target: Element = cell, init: KeyboardEventInit = {}): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  };
  return { calls, cell, widget, outside, press };
}

describe('KeyRouter', () => {
  describe('guards: nothing is asked', () => {
    it('without an active cell', () => {
      const { calls, press } = setUp({ active: false });

      press();

      expect(calls).toEqual([]);
    });

    it('for a key from outside the grid cells', () => {
      const { calls, outside, press } = setUp();

      press(outside);

      expect(calls).toEqual([]);
    });

    it('for a key the content already handled with preventDefault()', () => {
      const { calls, cell, press } = setUp();
      cell.addEventListener('keydown', (event) => event.preventDefault());

      press();

      expect(calls).toEqual([]);
    });

    it('for a key typed while composing (IME)', () => {
      const { calls, press } = setUp();

      press(undefined, { isComposing: true });

      expect(calls).toEqual([]);
    });
  });

  it('a running gesture takes every key, even one it passes, before interaction mode', () => {
    const { calls, press } = setUp({ gesture: true, mode: 'interaction' });

    press();

    expect(calls).toEqual(['gesture']);
  });

  it('the cell that is edited takes every key, before interaction mode', () => {
    const { calls, widget, press } = setUp({ editing: true, mode: 'interaction' });

    press(widget);

    expect(calls).toEqual(['field']);
  });

  it('interaction mode takes every key, from the cell or a widget in it', () => {
    const { calls, widget, press } = setUp({ mode: 'interaction' });

    press();
    press(widget);

    expect(calls).toEqual(['interaction', 'interaction']);
  });

  it('in navigation mode, a key typed into a widget stays with the widget', () => {
    const { calls, widget, press } = setUp();

    press(widget);

    expect(calls).toEqual([]);
  });

  it('asks the navigation handlers in the keyboard contract order', () => {
    const { calls, press } = setUp();

    press();

    expect(calls).toEqual([
      'menu',
      'cellMenu',
      'rowMoving',
      'treeToggle',
      'rowDetail',
      'notes',
      'editing',
      'resizing',
      'gapRows',
      'rowGrouping',
      'collapsing',
      'sorting',
      'history',
      'fill',
      'clear',
      'clipboard',
      'rowMarks',
      'cells',
      'rowEditing',
      'selection',
      'focus',
    ]);
  });

  it('stops at the first handler that returns stop', () => {
    const { calls, press } = setUp({ outcomes: { resizing: 'stop' } });

    press();

    expect(calls).toEqual([
      'menu',
      'cellMenu',
      'rowMoving',
      'treeToggle',
      'rowDetail',
      'notes',
      'editing',
      'resizing',
    ]);
  });

  it('never prevents the default itself', () => {
    const { press } = setUp({ outcomes: { focus: 'stop' } });

    expect(press().defaultPrevented).toBe(false);
  });
});
