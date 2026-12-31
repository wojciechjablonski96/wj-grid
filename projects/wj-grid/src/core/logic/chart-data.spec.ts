import {
  allCells,
  chartSource,
  groupRow,
  rowsOf,
  type TestColumn,
  type TestRow,
  WRONG,
} from './chart-cells.testing';
import { drawnSeries, readChart } from './chart-data';
import { planChart, swapChart } from './chart-plan';

const IDS = ['city', 'sales', 'costs'];
const COLUMNS: TestColumn[] = [{ id: 'city', isRowHeader: true }, 'sales', 'costs'];
const CITIES = rowsOf(IDS, ['Rome', 10, 4], ['Oslo', 20, 8], ['Bonn', 30, 12]);

const planFor = (columns: readonly TestColumn[], rows: readonly TestRow[]) =>
  planChart(allCells(columns, rows), chartSource(columns, rows));

const read = (columns: readonly TestColumn[], rows: readonly TestRow[]) =>
  readChart(planFor(columns, rows), chartSource(columns, rows));

const placesOf = ({ placeCount, placeName }: ReturnType<typeof read>) =>
  Array.from({ length: placeCount }, (_, place) => placeName(place));

const seriesNames = (data: ReturnType<typeof read>) => data.series.map(({ name }) => name);

describe('readChart (#891)', () => {
  it('has a place for each row and a series for each column', () => {
    const data = read(COLUMNS, CITIES);
    expect(placesOf(data)).toEqual([['Rome'], ['Oslo'], ['Bonn']]);
    expect(seriesNames(data)).toEqual([['sales'], ['costs']]);
    expect(data.series.map(({ numbers }) => numbers)).toEqual([
      [10, 20, 30],
      [4, 8, 12],
    ]);
  });

  it('is turned round by a swap', () => {
    const source = chartSource(COLUMNS, CITIES);
    const data = readChart(swapChart(planFor(COLUMNS, CITIES)), source);
    expect(placesOf(data)).toEqual([['sales'], ['costs']]);
    expect(seriesNames(data)).toEqual([['Rome'], ['Oslo'], ['Bonn']]);
    expect(data.series[1].numbers).toEqual([20, 8]);
    expect(data.series[1].textAt(1)).toBe('8 km');
  });

  it('has the texts as the cells write them', () => {
    expect(read(COLUMNS, CITIES).series[0].textAt(2)).toBe('30 km');
  });

  it('has blanks where there is no number, and says which series has a wrong formula', () => {
    const rows = rowsOf(IDS, ['Rome', 10, null], ['Oslo', WRONG, 8], ['Bonn', Number.NaN, 5n]);
    const [sales, costs] = read(COLUMNS, rows).series;
    expect(sales).toMatchObject({ numbers: [10, null, null], hasWrong: true });
    expect(costs).toMatchObject({ numbers: [null, 8, 5], hasWrong: false });
  });

  it('has a blank for the total of a group with a wrong formula', () => {
    const groups = [groupRow(['A'], { sales: 5 }), groupRow(['B'], { sales: WRONG })];
    const data = read(COLUMNS, groups);
    expect(placesOf(data)).toEqual([['A'], ['B']]);
    expect(data.series).toMatchObject([{ numbers: [5, null], hasWrong: true }]);
  });

  it('has a blank for a number too large to draw, and zero for one too small', () => {
    const rows = rowsOf(IDS, ['Rome', 10n ** 400n, 1], ['Oslo', -Number.MAX_VALUE, 5e-324]);
    const [sales, costs] = read(COLUMNS, rows).series;
    expect(sales.numbers).toEqual([null, null]);
    expect(costs.numbers).toEqual([1, 0]);
  });

  it('counts the rows without a name, from the ones that were taken', () => {
    const unnamed = rowsOf(IDS, ['Rome', 1, 1], ['', 2, 2], [null, 3, 3]);
    const plan = planFor(COLUMNS, unnamed);
    expect(placesOf(readChart(plan, chartSource(COLUMNS, unnamed)))).toEqual([
      ['Rome'],
      ['2'],
      ['3'],
    ]);
    const later = readChart(plan, chartSource(COLUMNS, unnamed.slice(1)));
    expect(placesOf(later)).toEqual([['2'], ['3']]);
  });

  it('names series apart that have the same name', () => {
    const twins = rowsOf(IDS, ['Rossi', 1, 2], ['Rossi', 3, 4]);
    const plan = swapChart(planFor(COLUMNS, twins));
    const data = readChart(plan, chartSource(COLUMNS, twins));
    expect(seriesNames(data)).toEqual([['Rossi (1)'], ['Rossi (2)']]);
  });

  describe('names of several parts', () => {
    const quarter = (year: string, name: string) => ({ id: year + name, names: [year, name] });

    it('lose what they share, which is said once', () => {
      const columns = [quarter('2025', 'Q1'), quarter('2025', 'Q2')];
      const data = read(columns, rowsOf(['2025Q1', '2025Q2'], [1, 2]));
      expect(placesOf(data)).toEqual([['Q1'], ['Q2']]);
      expect(data).toMatchObject({ shared: ['2025'] });
    });

    it('are whole when they share nothing', () => {
      const columns = [quarter('2025', 'Q1'), quarter('2026', 'Q1')];
      const data = read(columns, rowsOf(['2025Q1', '2026Q1'], [1, 2]));
      expect(placesOf(data)).toEqual([
        ['2025', 'Q1'],
        ['2026', 'Q1'],
      ]);
      expect(data.shared).toEqual([]);
    });

    it('are whole beside the total of a closed year', () => {
      const closed = { id: '2024', names: ['2024'], parts: new Set(['2024Q1']) };
      const columns = [closed, quarter('2025', 'Q1'), quarter('2025', 'Q2')];
      const data = read(columns, rowsOf(['2024', '2025Q1', '2025Q2'], [9, 1, 2]));
      expect(placesOf(data)).toEqual([['2024'], ['2025', 'Q1'], ['2025', 'Q2']]);
      expect(data.shared).toEqual([]);
    });

    it('are so for groups too', () => {
      const groups = [
        groupRow(['North', 'Oslo'], { sales: 5 }),
        groupRow(['North', 'Bergen'], { sales: 6 }),
      ];
      const data = read(COLUMNS, groups);
      expect(placesOf(data)).toEqual([['Oslo'], ['Bergen']]);
      expect(data).toMatchObject({ shared: ['North'] });
    });

    it('are whole beside a row of the app, which may be in another group', () => {
      const rows = [
        groupRow(['North', 'Oslo'], { sales: 5 }),
        { key: 1, groupKeys: ['South'], values: { city: 'Rome', sales: 7 } },
      ];
      const data = read(COLUMNS, rows);
      expect(placesOf(data)).toEqual([['North', 'Oslo'], ['Rome']]);
      expect(data).toMatchObject({ shared: [] });
    });
  });

  describe('after the grid changed', () => {
    const plan = planFor(COLUMNS, CITIES);

    it('stays as it was planned when a value is no number any more', () => {
      const edited = rowsOf(IDS, ['Rome', 'n/a', 4], ['Oslo', 'n/a', 8], ['Bonn', 'n/a', 12]);
      const data = readChart(plan, chartSource(COLUMNS, edited));
      expect(seriesNames(data)).toEqual([['sales'], ['costs']]);
      expect(placesOf(data)).toEqual([['Rome'], ['Oslo'], ['Bonn']]);
      expect(data.series[0].numbers).toEqual([null, null, null]);
    });

    it('stays the same way round with fewer rows than series, and says how many are gone', () => {
      const data = readChart(plan, chartSource(COLUMNS, CITIES.slice(2)));
      expect(placesOf(data)).toEqual([['Bonn']]);
      expect(data).toMatchObject({ goneRows: 2, goneColumns: 0 });
      expect(data.placeIndex(0)).toBe(2);
      expect(seriesNames(data)).toEqual([['sales'], ['costs']]);
    });

    it('keeps the place of a series, and so its colour, when one before it is gone', () => {
      const data = readChart(plan, chartSource([COLUMNS[0], 'costs'], CITIES));
      expect(data.series.map(({ index }) => index)).toEqual([1]);
      expect(data).toMatchObject({ goneRows: 0, goneColumns: 1 });
    });

    it('numbers the rows when the column of their names is gone', () => {
      const withNames = chartSource(COLUMNS, CITIES);
      const source = { ...withNames, columns: withNames.columns.slice(1) };
      expect(placesOf(readChart(planFor(COLUMNS, CITIES), source))).toEqual([['1'], ['2'], ['3']]);
    });

    it('follows a new name', () => {
      const renamed = [
        { id: 'city', isRowHeader: true },
        { id: 'sales', names: ['Vendite'] },
        'costs',
      ];
      const edited = rowsOf(IDS, ['Roma', 10, 4], ['Oslo', 20, 8], ['Bonn', 30, 12]);
      const data = readChart(plan, chartSource(renamed, edited));
      expect(placesOf(data)[0]).toEqual(['Roma']);
      expect(seriesNames(data)[0]).toEqual(['Vendite']);
    });
  });
});

describe('drawnSeries (#891)', () => {
  const ids = Array.from({ length: 8 }, (_, index) => `s${index}`);
  const rows = rowsOf(ids, ...Array.from({ length: 9 }, () => ids.map((_, index) => index)));
  const plan = planFor(ids, rows);

  it('are the first six that were taken', () => {
    const data = readChart(plan, chartSource(ids, rows));
    expect(data.series).toHaveLength(8);
    expect(drawnSeries(data).map(({ name }) => name[0])).toEqual(ids.slice(0, 6));
  });

  it('are fewer when one of them is gone: no other gets its colour', () => {
    const data = readChart(plan, chartSource(ids.slice(1), rows));
    expect(drawnSeries(data).map(({ name }) => name[0])).toEqual(ids.slice(1, 6));
    expect(drawnSeries(data).map(({ color }) => color)).toEqual([1, 2, 3, 4, 5]);
  });

  it('are the next ones when the first six are all gone', () => {
    const data = readChart(plan, chartSource(ids.slice(6), rows));
    expect(drawnSeries(data).map(({ name }) => name[0])).toEqual(['s6', 's7']);
    expect(drawnSeries(data).map(({ color }) => color)).toEqual([0, 1]);
  });

  it('are none without any', () => {
    expect(drawnSeries(readChart(plan, chartSource([], rows)))).toEqual([]);
  });
});
