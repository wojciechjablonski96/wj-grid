import { gridElement, settle } from './testing/grid-dom';
import { SHIFTS, SHIFT_COLUMNS, pivotTable } from './testing/pivot-host';
import { askPivot, showServerPivot } from './testing/pivot-server';

const WARDS = ['A (3) | 8 | 4 | 12', 'B (3) | 2 | 6 | 8', 'C (1) | 7 | · | 7'];
const TOTAL = 'Total | 17 | 10 | 27';

const CLOSED = Object.fromEntries(['A', 'B', 'C'].map((ward) => [`[["ward","${ward}"]]`, false]));

describe('WjGrid: the groups of a pivot that a server makes (#889, D8 and D9)', () => {
  it('has the innermost groups whole: they do not open, and nothing is asked for them', async () => {
    const { host, server } = await showServerPivot((shown) =>
      shown.openRowGroups.set({ '[["ward","A"]]': true }),
    );

    expect(server.calls).toHaveLength(2);
    expect(gridElement().querySelector('[data-wj-grid-group]')).toBeNull();
    expect(pivotTable()).toEqual([...WARDS, TOTAL]);
    expect(host.openRowGroups()).toEqual({ '[["ward","A"]]': true });
  });

  it('reads the groups in a group once it opens, with the columns that there are', async () => {
    const { host, server } = await showServerPivot((shown) => {
      shown.groupBy.set(['ward', 'role']);
      shown.openRowGroups.set(CLOSED);
    });
    expect(server.calls).toHaveLength(2);

    host.openRowGroups.set({ ...CLOSED, '[["ward","A"]]': true });
    await settle();
    expect(server.waiting().map(({ kind, of }) => [kind, of])).toEqual([['pivot', ['A']]]);
    expect(server.lastPivot().columnId).toBe('role');

    await server.serve();
    expect(pivotTable()).toEqual([
      WARDS[0],
      'Doctor (1) | · | 4 | 4',
      'Nurse (2) | 8 | · | 8',
      ...WARDS.slice(1),
      TOTAL,
    ]);
  });

  describe('with more groups than those of a page', () => {
    it('reads the rest of them as it is shown, and counts every row meanwhile', async () => {
      const { server } = await askPivot((shown) => shown.groupBy.set(['ward', 'role']), {
        pageSize: 1,
      });
      await server.waiting()[0].answer();
      await server.waiting()[0].answer();
      expect(pivotTable()[0]).toBe('A (3) | 8 | 4 | 12');
      expect(pivotTable().at(-1)).toBe(TOTAL);
      expect(pivotTable().join()).not.toContain('B (3)');

      await server.serve();
      expect(pivotTable()).toEqual(
        expect.arrayContaining(['B (3) | 2 | 6 | 8', 'C (1) | 7 | · | 7', TOTAL]),
      );
      const pages = server.calls.map(({ of, request }) => JSON.stringify([of, request.pageIndex]));
      expect(new Set(pages.slice(1)).size).toBe(pages.length - 1);
    });

    it('shows a page of the outermost ones, and always the total of all the rows', async () => {
      const { server } = await showServerPivot((shown) => shown.pageSize.set(2), { pageSize: 2 });
      expect(pivotTable()).toEqual([...WARDS.slice(0, 2), TOTAL]);
      // The headers, the groups of this page and the total.
      const rows = [...gridElement().querySelectorAll('[aria-rowindex]')];
      expect(rows.map((row) => row.ariaRowIndex)).toEqual(['1', '2', '3', '4']);
      expect(gridElement().querySelector('[aria-rowcount]')?.ariaRowCount).toBe('4');
      expect(server.lastPivot()).toMatchObject({ pageIndex: 0, pageSize: 2 });

      document.querySelector<HTMLElement>('wj-grid-paginator button[aria-label*="ext"]')!.click();
      await settle();
      await server.serve();
      expect(pivotTable()).toEqual([WARDS[2], TOTAL]);
      expect(server.calls.filter(({ kind }) => kind === 'columns')).toHaveLength(1);
    });

    it('gives those that are loaded to a file, and says that some are missing', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { host } = await showServerPivot((shown) => shown.pageSize.set(2), { pageSize: 2 });
      const { rows } = host.api.getTable();
      expect(rows).toHaveLength(3);
      expect(warn.mock.calls).toEqual([
        ['wj-grid: getTable() has only the rows loaded from the server.'],
      ]);
      warn.mockRestore();
    });
  });

  it('gives all its groups to a file without a word when they are all loaded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host } = await showServerPivot();
    expect(host.api.getTable().rows).toHaveLength(4);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('has no boxes: no group has a row to mark', async () => {
    const { host, server } = await showServerPivot((shown) => {
      shown.rowSelection.set('multiple');
      shown.columns.set([{ id: 'box', header: 'Choose', rowSelector: true }, ...SHIFT_COLUMNS]);
    });
    expect(gridElement().querySelector('input[type=checkbox]')).toBeNull();

    host.pivot.set(null);
    await settle();
    await server.serve();
    expect(gridElement().querySelector('input[type=checkbox]')).not.toBeNull();
  });

  it('asks for the filters, and again after a reload', async () => {
    const { host, server } = await showServerPivot();
    host.filters.set({ ward: { values: ['A'] } });
    await settle();
    await server.serve();
    expect(pivotTable()).toEqual([WARDS[0], 'Total | 8 | 4 | 12']);

    server.calls.length = 0;
    server.shifts = SHIFTS.filter(({ ward }) => ward === 'A').slice(0, 1);
    server.remote.reload();
    await settle();
    await server.serve();
    expect(server.calls.map(({ kind }) => kind)).toEqual(['columns', 'pivot']);
    expect(pivotTable()).toHaveLength(2);
  });
});
