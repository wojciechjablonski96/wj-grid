import { drawnSeries } from '../../core/logic/chart-data';
import { chartData } from '../../core/logic/chart-shapes.testing';
import { legendOf } from './chart-drawings';

describe('legendOf (#891, D12)', () => {
  const LOOK = { place: null, other: 'Other', locale: 'en' };
  const marksOf = (...args: Parameters<typeof legendOf>) =>
    legendOf(...args).items.map(({ mark }) => mark);

  it('has the marker of each line when there are two or more', () => {
    const data = chartData([1, 2], [3, 4]);
    expect(new Set(marksOf('lines', data, LOOK)).size).toBe(2);
    expect(new Set(marksOf('columns', data, LOOK)).size).toBe(1);
  });

  it('has the plain mark of the only line that is drawn, though more were taken', () => {
    const seven = chartData(...Array.from({ length: 7 }, () => [1, 2]));
    // The first five have left the grid: the sixth is drawn, and the seventh is of the next six.
    const data = { ...seven, series: seven.series.slice(5) };
    expect(drawnSeries(data)).toHaveLength(1);
    expect(marksOf('lines', data, LOOK)).toEqual(marksOf('columns', data, LOOK));
  });
});
