import {
  elapse,
  fakeDelays,
  gridElement,
  headerCell,
  headers,
  keydown,
  settle,
} from './testing/grid-dom';
import { BY_YEAR, SHIFTS, pivotTable } from './testing/pivot-host';
import { askPivot, showServerPivot } from './testing/pivot-server';

const YEARS = ['Ward', '2025, Sum of Hours', '2026, Sum of Hours', 'Total, Sum of Hours'];
const WARDS = ['A (3) | 8 | 4 | 12', 'B (3) | 2 | 6 | 8', 'C (1) | 7 | · | 7'];
const TOTAL = 'Total | 17 | 10 | 27';
const YEAR_2025 = 'pivot:[[["year","2025"]],"hours",null]';

const said = (): string => document.querySelector('wj-grid-pivot [aria-live]')!.textContent.trim();

describe('WjGrid: a pivot that a server makes (#889)', () => {
  it('asks for the columns and the groups, and shows the cells as they come', async () => {
    const { server } = await askPivot();
    expect(server.calls.map(({ kind }) => kind)).toEqual(
      expect.arrayContaining(['columns', 'pivot']),
    );
    expect(server.calls).toHaveLength(2);
    expect(server.lastPivot()).toMatchObject({
      columnId: 'ward',
      pivotColumns: ['year'],
      values: [{ columnId: 'hours', aggregate: 'sum' }],
      sort: null,
      maxPaths: 199,
    });
    // Nobody knows the years yet.
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);

    await server.serve();
    expect(headers()).toEqual(YEARS);
    expect(pivotTable()).toEqual([...WARDS, TOTAL]);
  });

  it('keeps the old pivot whole until the next one is there', async () => {
    const { host, server } = await showServerPivot();

    host.pivot.set({ columns: ['quarter'], values: [] });
    host.groupBy.set(['role']);
    await settle();
    expect(headers()).toEqual(YEARS);
    expect(pivotTable()).toEqual([...WARDS, TOTAL]);

    await server.serve();
    expect(headers()).toEqual(['Role', 'Q1, Rows', 'Q2, Rows', 'Total, Rows']);
    expect(pivotTable()).toEqual([
      'Doctor (2) | 1 | 1 | 2',
      'Nurse (4) | 2 | 2 | 4',
      'Blank (1) | 1 | · | 1',
      'Total | 4 | 3 | 7',
    ]);
  });

  it('shows the pivot until the groups are there, and the groups until the pivot is', async () => {
    const { host, server } = await showServerPivot();

    host.pivot.set(null);
    await settle();
    expect(headers()).toEqual(YEARS);
    expect(server.waiting().map(({ kind }) => kind)).toEqual(['groups']);
    expect(server.waiting()[0].request).toMatchObject({ aggregates: { hours: 'sum' } });

    await server.serve();
    expect(headers()).toContain('Quarter');
    expect(pivotTable()[0]).toContain('12');

    host.pivot.set(BY_YEAR);
    await settle();
    expect(headers()).toContain('Quarter');

    await server.serve();
    expect(headers()).toEqual(YEARS);
    expect(pivotTable()).toEqual([...WARDS, TOTAL]);
  });

  it('shows the groups again when its panel goes, and nothing of the pivot meanwhile', async () => {
    const { host, server } = await showServerPivot();

    host.hasPivot.set(false);
    await settle();
    expect(headers()).toContain('Quarter');
    expect(gridElement().textContent).not.toContain('2025');
    expect(pivotTable()).toEqual([]);
    expect(server.remote.status()).toBe('loading');
    expect(server.waiting().map(({ kind }) => kind)).toEqual(['groups']);

    await server.serve();
    expect(pivotTable()[0]).toMatch(/^A \(3\).* 12$/);
  });

  it('is only the total without row fields: no groups are asked for', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host, server } = await showServerPivot((shown) => {
      shown.groupBy.set([]);
      shown.pageSize.set(2);
    });

    expect(server.calls.map(({ kind }) => kind)).toEqual(['columns']);
    expect(pivotTable()).toEqual([TOTAL]);
    expect(host.grid().filteredRowCount()).toBe(7);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('shows the totals of the rows alone when there are too many columns', async () => {
    const { host, server } = await askPivot((shown) => shown.maxColumns.set(2));
    expect(server.lastPivot().maxPaths).toBe(1);

    await server.serve();
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);
    expect(pivotTable()).toEqual(['A (3) | 12', 'B (3) | 8', 'C (1) | 7', 'Total | 27']);
    expect(host.excess).toEqual([3]);
  });

  it('says that there is nothing when no row passes the filters', async () => {
    const { server } = await showServerPivot((_, { shifts }) => expect(shifts).toBe(SHIFTS));
    server.shifts = [];
    server.remote.reload();
    await server.serve();

    expect(pivotTable()).toEqual([]);
    expect(document.querySelector('wj-grid .live .state')).not.toBeNull();
  });

  describe('sort', () => {
    it('asks for the order by a cell, and keeps the old one until the answer', async () => {
      const { host, server } = await showServerPivot();

      host.sort.set([{ columnId: YEAR_2025, direction: 'desc' }]);
      await settle();
      expect(server.lastPivot().sort).toEqual({
        direction: 'desc',
        by: { path: ['2025'], value: 0 },
      });
      expect(pivotTable()).toEqual([...WARDS, TOTAL]);

      await server.serve();
      expect(headerCell(YEARS[1]).getAttribute('aria-sort')).toBe('descending');
      expect(pivotTable()).toEqual([WARDS[0], WARDS[2], WARDS[1], TOTAL]);
    });

    it('asks for a saved order before it knows the columns', async () => {
      const { server } = await askPivot((host) =>
        host.sort.set([
          { columnId: 'role', direction: 'asc' },
          { columnId: YEAR_2025, direction: 'asc' },
        ]),
      );

      expect(server.lastPivot().sort).toEqual({
        direction: 'asc',
        by: { path: ['2025'], value: 0 },
      });
      await server.serve();
      expect(pivotTable()).toEqual([WARDS[1], WARDS[2], WARDS[0], TOTAL]);
    });

    it('shows no order by a column that the answer does not have', async () => {
      await showServerPivot((host) =>
        host.sort.set([
          { columnId: 'pivot:[[["year","1999"]],"hours",null]', direction: 'asc' },
          { columnId: YEAR_2025, direction: 'desc' },
        ]),
      );

      const orders = YEARS.map((name) => headerCell(name).getAttribute('aria-sort'));
      expect(orders.filter((order) => order !== null && order !== 'none')).toEqual([]);
    });

    it('asks for the order of the rows once it is off', async () => {
      const { host, server } = await showServerPivot((shown) => {
        shown.groupBy.set([]);
        shown.sort.set([{ columnId: 'role', direction: 'desc' }]);
      });

      host.pivot.set(null);
      await settle();
      expect(server.waiting()[0].request).toMatchObject({
        sort: [{ columnId: 'role', direction: 'desc' }],
      });
    });
  });

  describe('when it fails', () => {
    it('says so in place of the rows, and asks again', async () => {
      const { server } = await askPivot();
      await server.waiting()[0].fail();
      expect(headers()).toEqual(['Ward', 'Sum of Hours']);
      const retry = document.querySelector<HTMLElement>('wj-grid-load-strip button')!;
      retry.click();
      await settle();

      await server.serve();
      expect(pivotTable()).toEqual([...WARDS, TOTAL]);
    });

    it('has the columns that are asked for, not those of the pivot before', async () => {
      const { host, server } = await showServerPivot();
      host.groupBy.set(['role']);
      await settle();
      await server.waiting()[0].fail();
      expect(headers()).toEqual(['Role', 'Sum of Hours']);
      expect(pivotTable()).toEqual([]);
    });
  });

  it('says a change at once, and the number of columns once it is known', async () => {
    const { server } = await showServerPivot();
    fakeDelays();
    const remove = document.querySelector<HTMLElement>(
      'wj-grid-pivot-list button[aria-label="Remove Year"]',
    )!;
    remove.focus();
    remove.click();
    await settle();
    await elapse();
    expect(said()).toBe('Year removed from Columns');

    await server.serve();
    await elapse();
    expect(said()).toBe('1 column');
  });

  it('is walked with the keys', async () => {
    await showServerPivot();
    gridElement().focus();
    keydown({ key: 'End', ctrlKey: true });
    await settle();
    expect(document.activeElement?.textContent.trim()).toBe('27');
  });
});
