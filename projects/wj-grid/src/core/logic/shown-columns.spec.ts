import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import {
  HiddenReason,
  collapseStates,
  hiddenReasons,
  sameReasons,
  searchedColumns,
  sameStates,
  shownColumns,
} from './shown-columns';

const column = (
  id: string,
  extra: Partial<WjGridColumnBase<unknown>> = {},
): WjGridColumnBase<unknown> => ({
  id,
  header: id,
  ...extra,
});

describe('searchedColumns (#274, D3)', () => {
  const idsOf = (
    columns: readonly WjGridColumnBase<unknown>[],
    visibility: Readonly<Record<string, boolean>> = {},
  ): string[] => searchedColumns(columns, columns[0].id, visibility).map(({ id }) => id);

  it('leaves out what the user hid, at any width, and what opts out', () => {
    const columns = [
      column('a'),
      column('hidden', { hideable: true, hideBelow: 90 }),
      column('narrow', { hideBelow: 90 }),
      column('closed', { columnGroup: 'g', showWhen: 'open' }),
      column('buttons', { quickFilter: false }),
    ];
    expect(idsOf(columns, { hidden: false })).toEqual(['a', 'narrow', 'closed']);
  });

  it('hides a column whose id is a name every object has (#721)', () => {
    const columns = [column('a'), column('constructor', { hideable: true, visible: false })];
    expect(idsOf(columns)).toEqual(['a']);
  });

  it('reads `visible` and `visibility` of a hideable column only, never of the always-shown one', () => {
    const columns = [
      column('a', { hideable: true, visible: false }),
      column('b', { visible: false }),
      column('c', { hideable: true, visible: false }),
    ];
    expect(idsOf(columns, { a: false, b: false })).toEqual(['a', 'b']);
    expect(idsOf(columns, { c: true })).toEqual(['a', 'b', 'c']);
  });
});

describe('hiddenReasons', () => {
  it('hides nothing by default', () => {
    expect(hiddenReasons([column('a'), column('b')], 'a', {}, 50).size).toBe(0);
  });

  it('hides a column whose hideBelow is wider than the grid, for space', () => {
    const columns = [column('a'), column('b', { hideBelow: 40 })];

    expect([...hiddenReasons(columns, 'a', {}, 39.9)]).toEqual([['b', 'space']]);
    expect(hiddenReasons(columns, 'a', {}, 40).size).toBe(0);
  });

  it('hides nothing for space before the first measure', () => {
    const columns = [column('a'), column('b', { hideBelow: 40 })];

    expect(hiddenReasons(columns, 'a', {}, Infinity).size).toBe(0);
  });

  it('hides a hideable column the user hid, else its declared visible', () => {
    const columns = [
      column('a'),
      column('b', { hideable: true }),
      column('c', { hideable: true, visible: false }),
    ];

    expect([...hiddenReasons(columns, 'a', { b: false }, 50)]).toEqual([
      ['b', 'user'],
      ['c', 'user'],
    ]);
    expect(hiddenReasons(columns, 'a', { c: true }, 50).size).toBe(0);
  });

  it('ignores visibility on a column that is not hideable', () => {
    const columns = [column('a'), column('b'), column('c', { visible: false })];

    expect(hiddenReasons(columns, 'a', { b: false }, 50).size).toBe(0);
  });

  it('gives space when both reasons apply', () => {
    const columns = [column('a'), column('b', { hideable: true, hideBelow: 40 })];

    expect(hiddenReasons(columns, 'a', { b: false }, 30).get('b')).toBe('space');
  });

  it('never hides the always-shown column', () => {
    const columns = [column('a', { hideable: true, hideBelow: 40 }), column('b')];

    expect(hiddenReasons(columns, 'a', { a: false }, 30).size).toBe(0);
  });
});

describe('sameReasons', () => {
  const reasons = (entries: [string, HiddenReason][]): ReadonlyMap<string, HiddenReason> =>
    new Map(entries);

  it('compares by value', () => {
    expect(sameReasons(reasons([['a', 'user']]), reasons([['a', 'user']]))).toBe(true);
    expect(sameReasons(reasons([]), reasons([]))).toBe(true);
  });

  it('tells a different reason, id or size apart', () => {
    expect(sameReasons(reasons([['a', 'user']]), reasons([['a', 'space']]))).toBe(false);
    expect(sameReasons(reasons([['a', 'user']]), reasons([['b', 'user']]))).toBe(false);
    expect(sameReasons(reasons([['a', 'user']]), reasons([]))).toBe(false);
  });
});

describe('shownColumns', () => {
  const columns = [column('a'), column('b'), column('c')];
  const ids = (shown: readonly WjGridColumnBase<unknown>[]): string[] =>
    shown.map((each) => each.id);

  it('follows the order given', () => {
    expect(ids(shownColumns(columns, ['c', 'a', 'b'], new Map()))).toEqual(['c', 'a', 'b']);
  });

  it('leaves out the hidden columns', () => {
    expect(ids(shownColumns(columns, ['a', 'b', 'c'], new Map([['b', 'user']])))).toEqual([
      'a',
      'c',
    ]);
  });

  it('leaves out the ids no column declares', () => {
    expect(ids(shownColumns(columns, ['x', 'a', 'b', 'c'], new Map()))).toEqual(['a', 'b', 'c']);
  });
});

describe('collapse (#264, PR 2)', () => {
  /** CUJ 5: Name, then "Shift" over Start and End (open), Break (always), Hours (closed). */
  const SHIFT = [
    column('name'),
    column('start', { columnGroup: 'shift', showWhen: 'open', hideable: true }),
    column('end', { columnGroup: 'shift', showWhen: 'open', hideable: true }),
    column('break', { columnGroup: 'shift', hideable: true }),
    column('hours', { columnGroup: 'shift', showWhen: 'closed', hideable: true }),
  ];
  const GROUP_IDS = new Set(['shift']);

  function states(
    visibility: Record<string, boolean> = {},
    columns = SHIFT,
    alwaysShown = 'name',
  ): ReadonlyMap<string, boolean> {
    return collapseStates(columns, alwaysShown, visibility, GROUP_IDS, () => false);
  }

  describe('collapseStates', () => {
    it('holds a declared collapsible group with its state', () => {
      expect(states()).toEqual(new Map([['shift', false]]));
      expect(collapseStates(SHIFT, 'name', {}, GROUP_IDS, () => true)).toEqual(
        new Map([['shift', true]]),
      );
    });

    it('leaves out a group whose columns all show always, or an undeclared group', () => {
      const plain = SHIFT.map((source) => ({ ...source, showWhen: undefined }));

      expect(states({}, plain).size).toBe(0);
      expect(collapseStates(SHIFT, 'name', {}, new Set(), () => false).size).toBe(0);
    });

    it('leaves out a group the closed state would empty (CUJ 6)', () => {
      expect(states({ break: false, hours: false }).size).toBe(0);
      expect(states({ break: false }).size).toBe(1);
    });

    it('leaves out a group the open state would empty, the symmetric case', () => {
      expect(states({ start: false, end: false, break: false }).size).toBe(0);
    });

    it('ignores hideBelow, so the width never changes it', () => {
      const narrow = SHIFT.map((source) =>
        source.id === 'hours' || source.id === 'break' ? { ...source, hideBelow: 100 } : source,
      );

      expect(states({}, narrow).size).toBe(1);
    });

    it('counts the always-shown column as shown in both states, never as a reason', () => {
      const withName = SHIFT.map((source) =>
        source.id === 'name' ? { ...source, columnGroup: 'shift' } : source,
      );
      const onlyName = [
        column('name', { columnGroup: 'shift', showWhen: 'open' }),
        column('note', { columnGroup: 'shift' }),
      ];

      expect(states({ start: false, end: false, break: false }, withName).size).toBe(1);
      expect(states({}, onlyName).size).toBe(0);
    });
  });

  describe('hiddenReasons', () => {
    it('hides the columns that do not match the state, as collapsed', () => {
      expect([...hiddenReasons(SHIFT, 'name', {}, 50, new Map([['shift', false]]))]).toEqual([
        ['start', 'collapsed'],
        ['end', 'collapsed'],
      ]);
      expect([...hiddenReasons(SHIFT, 'name', {}, 50, new Map([['shift', true]]))]).toEqual([
        ['hours', 'collapsed'],
      ]);
    });

    it('checks space, then the user, then the state (D5)', () => {
      const reasons = hiddenReasons(
        SHIFT.map((source) => (source.id === 'start' ? { ...source, hideBelow: 60 } : source)),
        'name',
        { end: false },
        50,
        new Map([['shift', false]]),
      );

      expect(reasons.get('start')).toBe('space');
      expect(reasons.get('end')).toBe('user');
    });

    it('never hides the always-shown column', () => {
      const columns = [
        column('name', { columnGroup: 'shift', showWhen: 'open' }),
        ...SHIFT.slice(1),
      ];

      expect(hiddenReasons(columns, 'name', {}, 50, new Map([['shift', false]])).has('name')).toBe(
        false,
      );
    });
  });

  it('sameStates compares by value', () => {
    expect(sameStates(new Map([['a', true]]), new Map([['a', true]]))).toBe(true);
    expect(sameStates(new Map([['a', true]]), new Map([['a', false]]))).toBe(false);
    expect(sameStates(new Map([['a', true]]), new Map())).toBe(false);
  });
});
