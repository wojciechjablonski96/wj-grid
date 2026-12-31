import { legendOfPie, legendOfSeries } from './chart-legend';
import { chartData } from './chart-shapes.testing';

const DATA = chartData([1, null], [30, 40]);

describe('legendOfSeries (#891, D13)', () => {
  const legend = (place: number | null, hasMarkers = false) =>
    legendOfSeries(DATA, { place, hasMarkers });

  it('has each series, without a value until a place is pointed at', () => {
    expect(legend(null)).toMatchObject({
      heading: '',
      items: [
        { color: 0, words: 's1', value: '' },
        { color: 1, words: 's2', value: '' },
      ],
    });
  });

  it('has the name of the place that is pointed at, and the texts of its cells', () => {
    expect(legend(1).heading).toBe('p2');
    expect(legend(1).items.map(({ value }) => value)).toEqual(['', '40']);
  });

  it('starts with what the names share', () => {
    const shared = { ...DATA, shared: ['2025'] };
    expect(legendOfSeries(shared, { place: null, hasMarkers: false }).heading).toBe('2025');
    expect(legendOfSeries(shared, { place: 0, hasMarkers: false }).heading).toBe('2025, p1');
  });

  it('has the markers of the lines, each of its own shape, or else one shape for all', () => {
    const marks = (hasMarkers: boolean) =>
      new Set(legend(null, hasMarkers).items.map(({ mark }) => mark));
    expect(marks(true).size).toBe(2);
    expect(marks(false).size).toBe(1);
  });
});

describe('legendOfPie (#891, D13)', () => {
  const words = { other: 'Other', locale: 'en' };

  it('has the parts, always with their values and percentages', () => {
    const { heading, items } = legendOfPie(chartData([1, null, 3]), words);
    expect(heading).toBe('s1');
    expect(items).toMatchObject([
      { color: 0, words: 'p1', value: '1 (25%)' },
      { color: 1, words: 'p3', value: '3 (75%)' },
    ]);
  });

  it('writes the sum of the others in the locale of the grid', () => {
    const data = chartData([5000, 5000, 5000, 5000, 5000, 500.5, 999]);
    expect(legendOfPie(data, words).items.at(-1)).toMatchObject({
      color: 'other',
      words: 'Other',
      value: '1,499.5 (5.7%)',
    });
  });
});
