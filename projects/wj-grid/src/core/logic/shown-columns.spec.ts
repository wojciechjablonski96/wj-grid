import { WjGridColumn } from '../model/wj-grid-column';
import { HiddenReason, hiddenReasons, sameReasons, shownColumns } from './shown-columns';

const column = (id: string, extra: Partial<WjGridColumn<unknown>> = {}): WjGridColumn<unknown> => ({
  id,
  header: id,
  ...extra,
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
  const ids = (shown: readonly WjGridColumn<unknown>[]): string[] => shown.map((each) => each.id);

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
