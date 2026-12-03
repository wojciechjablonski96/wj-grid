import { SharedChild, distributeWidth, groupBounds } from './group-widths';

const child = (id: string, width: number, min = 0, max = Infinity): SharedChild => ({
  id,
  width,
  bounds: { min, max },
});

const total = (widths: Readonly<Record<string, number>>): number =>
  Object.values(widths).reduce((sum, width) => sum + width, 0);

describe('distributeWidth (#448, D3)', () => {
  it('shares a wider group in proportion to the widths the resize began with', () => {
    expect(distributeWidth([child('amount', 8), child('date', 12)], 25)).toEqual({
      amount: 10,
      date: 15,
    });
  });

  it('shares a narrower group the same way', () => {
    expect(distributeWidth([child('amount', 8), child('date', 12)], 15)).toEqual({
      amount: 6,
      date: 9,
    });
  });

  it('keeps a child at its minimum and gives the rest to the others', () => {
    expect(distributeWidth([child('a', 10, 8), child('b', 10)], 12)).toEqual({ a: 8, b: 4 });
  });

  it('keeps a child at its maximum and gives the rest to the others', () => {
    expect(distributeWidth([child('a', 10, 0, 12), child('b', 10)], 40)).toEqual({ a: 12, b: 28 });
  });

  it('freezes the minimums first when they add more than the maximums take away', () => {
    const widths = distributeWidth([child('a', 10, 9), child('b', 10, 0, 6), child('c', 10)], 15);
    expect(widths).toEqual({ a: 9, b: 3, c: 3 });
  });

  it('keeps the total within the sum of the bounds', () => {
    const children = [child('a', 10, 4, 12), child('b', 10, 6, 14)];
    expect(distributeWidth(children, 2)).toEqual({ a: 4, b: 6 });
    expect(distributeWidth(children, 100)).toEqual({ a: 12, b: 14 });
  });

  it('gives whole sixteenths of a rem that sum exactly to the total asked for', () => {
    const widths = distributeWidth([child('a', 7), child('b', 7), child('c', 7)], 10);
    expect(total(widths)).toBe(10);
    for (const width of Object.values(widths)) {
      expect(Number.isInteger(width * 16)).toBe(true);
    }
    // 160 sixteenths over three: the leftover goes to the earlier ties.
    expect(widths).toEqual({ a: 54 / 16, b: 53 / 16, c: 53 / 16 });
  });

  it('rounds the total to 1/16 rem', () => {
    expect(total(distributeWidth([child('a', 5), child('b', 5)], 10.01))).toBe(10);
  });

  it('gives the starting widths back when the total is the starting total', () => {
    const children = [child('a', 6.25), child('b', 9.5), child('c', 3)];
    distributeWidth(children, 40);
    expect(distributeWidth(children, 18.75)).toEqual({ a: 6.25, b: 9.5, c: 3 });
  });

  it('keeps sixteenths inside bounds that are not whole sixteenths', () => {
    const widths = distributeWidth([child('a', 10, 4.3), child('b', 10)], 5);
    expect(widths['a']).toBeGreaterThanOrEqual(4.3);
    expect(total(widths)).toBe(5);
  });

  it('gives one child the whole width', () => {
    expect(distributeWidth([child('only', 8, 2, 20)], 13)).toEqual({ only: 13 });
  });

  it('shares equally when every child starts at 0', () => {
    expect(distributeWidth([child('a', 0), child('b', 0)], 8)).toEqual({ a: 4, b: 4 });
  });
});

describe('groupBounds (#448, D6)', () => {
  it('adds the fixed width to the sums of the minimums and maximums', () => {
    expect(groupBounds([child('a', 8, 2, 10), child('b', 8, 3, 12)], 6)).toEqual({
      min: 11,
      max: 28,
    });
  });

  it('has no maximum when a child has none', () => {
    expect(groupBounds([child('a', 8, 2, 10), child('b', 8, 3)], 0).max).toBe(Infinity);
  });
});
