import { QUARTERS, REGIONS, salesOf, STATES, toneOf } from './sales';

describe('salesOf', () => {
  const sales = salesOf(1000);

  it('makes the same lines each time', () => {
    expect(sales).toHaveLength(1000);
    expect(salesOf(1000)).toEqual(sales);
  });

  it('gives each line an id of its own', () => {
    expect(new Set(sales.map(({ id }) => id)).size).toBe(1000);
  });

  it('has the lines in the order of their regions, by name', () => {
    const regions = sales.map(({ region }) => region);
    expect(regions).toEqual([...regions].sort());
    expect([...new Set(regions)]).toEqual([...REGIONS]);
  });

  it('has four lines in the first region, and many in each of the others', () => {
    const countOf = (region: string): number =>
      sales.filter((sale) => sale.region === region).length;
    const [first, ...others] = REGIONS.map(countOf);
    expect(first).toBe(4);
    expect(Math.min(...others)).toBeGreaterThan(100);
  });

  it('has every quarter in every region', () => {
    for (const region of REGIONS) {
      const quarters = sales.filter((sale) => sale.region === region).map((sale) => sale.quarter);
      expect([...new Set(quarters)].sort()).toEqual([...QUARTERS]);
    }
  });

  it('has twelve months in each trend, and a revenue that is a formula', () => {
    expect(sales.every(({ trend }) => trend.length === 12)).toBe(true);
    expect(new Set(sales.map(({ revenue }) => revenue))).toEqual(new Set(['=[units] * [price]']));
  });
});

describe('toneOf', () => {
  it('is good for what is paid, and bad for what is late', () => {
    expect(STATES.map(toneOf)).toEqual([null, 'good', 'bad']);
  });
});
