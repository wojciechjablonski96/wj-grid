import { type MarkedTotals, markedTotals } from './marked-totals';

/* What marked cells add up to (#292, D4). */

/** Of cells with these values, none of them wrong. */
function totalsOf(values: readonly unknown[]): MarkedTotals | null {
  return markedTotals(values.map((value) => ({ value, isWrong: false })));
}

describe('markedTotals', () => {
  it('counts what is not blank, and adds up the numbers', () => {
    expect(totalsOf([1, 'a', null, 3, '', undefined, true, new Date(2026, 0, 1)])).toEqual({
      count: 5,
      numbers: { sum: 4, average: 2, min: 1, max: 3 },
    });
  });

  it('has no numbers for texts and dates alone', () => {
    expect(totalsOf(['7', new Date(2026, 0, 1)])).toEqual({ count: 2, numbers: null });
  });

  it('leaves out what is no number to add up', () => {
    expect(totalsOf([NaN, Infinity, 2])?.numbers).toMatchObject({ sum: 2, max: 2 });
  });

  it('keeps big integers exact, until a plain number is among them', () => {
    const big = 12345678901234567890n;
    expect(totalsOf([big, 1n])?.numbers).toMatchObject({ sum: big + 1n, min: 1n, max: big });
    expect(totalsOf([2n, 0.5])?.numbers).toEqual({
      sum: 2.5,
      average: 1.25,
      min: 0.5,
      max: 2n,
    });
  });

  it('says nothing of a single cell', () => {
    expect(totalsOf([5])).toBeNull();
  });

  it('takes more values than a call takes arguments', () => {
    const values = Array.from({ length: 300_000 }, (_, index) => index);
    expect(totalsOf(values)?.numbers).toMatchObject({ min: 0, max: 299_999 });
  });

  it('says nothing with a formula that is wrong among them (#887, D13)', () => {
    const right = { value: 2, isWrong: false };
    expect(markedTotals([right, right, { value: null, isWrong: true }])).toBeNull();
    expect(markedTotals([right, { value: null, isWrong: false }])?.count).toBe(1);
  });
});
