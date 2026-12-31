import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type HeldRow, formulaColumn } from './formula-column.testing';
import { GroupEntry } from './group-moves';

/* Rows with formulas that are dragged to another group (#887, D10); the rest: row-moving.spec.ts. */

const TEN = { value: 10 };
const RESULT_TEN = { value: '=5 * 2' };
const WRONG = { value: '=5 *' };

function entryOf(rows: readonly HeldRow[], extra: Partial<WjGridColumnBase<HeldRow>> = {}) {
  return new GroupEntry(rows, [formulaColumn({ '=5 * 2': 10 }, extra)], () => true);
}

describe('GroupEntry, with formulas (#887)', () => {
  it('writes the value of the group: a result, and never the formula', () => {
    const moved = { value: 3 };
    const entry = entryOf([moved]);
    expect(entry.mayJoin([RESULT_TEN])).toBe(true);
    expect(entry.changesTo(RESULT_TEN)).toEqual([
      { row: moved, columnId: 'value', value: 10, previous: 3 },
    ]);
  });

  it('leaves alone a formula whose result is that of the group', () => {
    const entry = entryOf([RESULT_TEN]);
    expect(entry.mayJoin([TEN])).toBe(true);
    expect(entry.changesTo(TEN)).toEqual([]);
  });

  it('takes no row there if a formula would be lost, right or wrong', () => {
    expect(entryOf([RESULT_TEN]).mayJoin([{ value: 3 }])).toBe(false);
    expect(entryOf([WRONG]).mayJoin([TEN])).toBe(false);
    expect(entryOf([{ value: 3 }, RESULT_TEN]).mayJoin([{ value: 4 }])).toBe(false);
  });

  it('puts a wrong one with the blanks', () => {
    expect(entryOf([WRONG]).mayJoin([{ value: null }])).toBe(true);
  });
});
