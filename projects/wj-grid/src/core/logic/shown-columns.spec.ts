import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import {
  HiddenReason,
  alwaysShownId,
  hiddenReasons,
  sameReasons,
  searchedColumns,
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

describe('alwaysShownId', () => {
  it('is the row header, then the first column with data, then the first', () => {
    const box = column('box', { rowSelector: true });
    const name = column('name');
    const header = column('header', { rowHeader: true });

    expect(alwaysShownId([box, name, header])).toBe('header');
    expect(alwaysShownId([box, name])).toBe('name');
    expect(alwaysShownId([box])).toBe('box');
    expect(alwaysShownId([])).toBeUndefined();
  });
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

describe('hiddenReasons, with the columns their groups hide (#264, PR 2)', () => {
  const columns = [
    column('name'),
    column('start', { hideable: true, hideBelow: 60 }),
    column('end', { hideable: true }),
    column('break', { hideable: true }),
  ];

  it('checks space, then the user, then the group (D5)', () => {
    const collapsed = new Set(['start', 'end', 'break']);

    expect([...hiddenReasons(columns, 'name', { end: false }, 50, collapsed)]).toEqual([
      ['start', 'space'],
      ['end', 'user'],
      ['break', 'collapsed'],
    ]);
  });

  it('never hides the always-shown column', () => {
    expect(hiddenReasons(columns, 'name', {}, 90, new Set(['name'])).size).toBe(0);
  });
});
