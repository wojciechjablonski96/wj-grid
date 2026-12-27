import { markedTotals } from './marked-totals';

/* What marked cells add up to (#292, D4). */

describe('markedTotals', () => {
  it('counts what is not blank, and adds up the numbers', () => {
    expect(markedTotals([1, 'a', null, 3, '', undefined, true, new Date(2026, 0, 1)])).toEqual({
      count: 5,
      numbers: { sum: 4, average: 2, min: 1, max: 3 },
    });
  });

  it('has no numbers for texts and dates alone', () => {
    expect(markedTotals(['7', new Date(2026, 0, 1)])).toEqual({ count: 2, numbers: null });
  });

  it('leaves out what is no number to add up', () => {
    expect(markedTotals([NaN, Infinity, 2])?.numbers).toMatchObject({ sum: 2, max: 2 });
  });

  it('keeps big integers exact, until a plain number is among them', () => {
    const big = 12345678901234567890n;
    expect(markedTotals([big, 1n])?.numbers).toMatchObject({ sum: big + 1n, min: 1n, max: big });
    expect(markedTotals([2n, 0.5])?.numbers).toEqual({
      sum: 2.5,
      average: 1.25,
      min: 0.5,
      max: 2n,
    });
  });

  it('says nothing of a single cell', () => {
    expect(markedTotals([5])).toBeNull();
  });

  it('takes more values than a call takes arguments', () => {
    const values = Array.from({ length: 300_000 }, (_, index) => index);
    expect(markedTotals(values)?.numbers).toMatchObject({ min: 0, max: 299_999 });
  });
});
