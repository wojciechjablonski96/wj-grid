import { type WjGridRowsMove, wjGridMoveRows } from './wj-grid-rows-move';

/* The app's rows after a move (#289, D1). */

describe('wjGridMoveRows (#289, D1)', () => {
  const [a, b, c, d, e] = Array.from('abcde', (id) => ({ id }));
  const rows = [a, b, c, d, e];
  const move = (
    moved: readonly { id: string }[],
    side: 'before' | 'after',
    anchor: { id: string } | null,
  ): WjGridRowsMove<{ id: string }> => ({ rows: moved, anchor, side, changes: [] });
  const ids = (result: readonly { id: string }[]): string => result.map(({ id }) => id).join('');

  it('puts a row before or after another', () => {
    expect(ids(wjGridMoveRows(rows, move([a], 'after', c)))).toBe('bcade');
    expect(ids(wjGridMoveRows(rows, move([e], 'before', b)))).toBe('aebcd');
  });

  it('puts several together, in the order of the move', () => {
    expect(ids(wjGridMoveRows(rows, move([a, e], 'after', c)))).toBe('bcaed');
    expect(ids(wjGridMoveRows(rows, move([d, b], 'before', a)))).toBe('dbace');
  });

  it('puts them last without an anchor', () => {
    expect(ids(wjGridMoveRows(rows, move([b], 'after', null)))).toBe('acdeb');
  });

  it('puts in the rows of another grid, last when the anchor is gone', () => {
    const received = { ...move([d, e], 'before', b), from: 'other' };
    expect(ids(wjGridMoveRows([a, b], received))).toBe('adeb');
    expect(ids(wjGridMoveRows([a], received))).toBe('ade');
    expect(ids(wjGridMoveRows([], { ...received, anchor: null }))).toBe('de');
  });

  it('leaves out what is not in the array', () => {
    expect(ids(wjGridMoveRows([a, b], move([c, a], 'after', b)))).toBe('ba');
  });

  it('gives the same array back when the anchor is not there, and changes none', () => {
    expect(wjGridMoveRows([a, b], move([a], 'after', c))).toEqual([a, b]);
    const before = [...rows];
    wjGridMoveRows(rows, move([a], 'after', c));
    expect(rows).toEqual(before);
  });
});
