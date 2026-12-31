import { TestBed } from '@angular/core/testing';
import { type WjGridRemoteRows, wjGridRemoteRows } from '@wojciechjablonski/grid-angular';
import {
  announcement,
  cell,
  elapse,
  fakeDelays,
  headerCell,
  headers,
  settle,
} from './testing/grid-dom';
import {
  BY_YEAR,
  type PivotHost,
  SHIFTS,
  type Shift,
  pivotTable,
  showPivot,
} from './testing/pivot-host';

/** The sum of the hours of the shifts that `isIn` takes, as the grid writes it: `·` for a blank. */
function hoursOf(isIn: (shift: Shift) => boolean): string {
  const hours = SHIFTS.filter((shift) => isIn(shift) && shift.hours !== null);
  return hours.length === 0 ? '·' : String(hours.reduce((sum, shift) => sum + shift.hours!, 0));
}

/** The shifts, from a server that has them all. */
function remoteShifts(): WjGridRemoteRows<Shift> {
  return TestBed.runInInjectionContext(() =>
    wjGridRemoteRows<Shift>({
      load: () => Promise.resolve({ rows: SHIFTS, total: SHIFTS.length }),
    }),
  );
}

const table = (configure: (host: PivotHost) => void) => showPivot(configure).then(pivotTable);

describe('WjGrid: a pivot (#888)', () => {
  it('has a row for each group, a column for each value, and the totals of both', async () => {
    await showPivot();

    expect(headers()).toEqual([
      'Ward',
      '2025, Sum of Hours',
      '2026, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    expect(pivotTable()).toEqual([
      'A (3) | 8 | 4 | 12',
      'B (3) | 2 | 6 | 8',
      'C (1) | 7 | · | 7',
      'Total | 17 | 10 | 27',
    ]);
  });

  it('keeps the labels in view on a phone', async () => {
    await showPivot((host) => host.width.set(22.5));
    expect(getComputedStyle(headerCell('Ward')).position).toBe('sticky');
    expect(headerCell('Ward').offsetWidth).toBe(8 * 16);
  });

  it('gives what a sum over the rows gives, in rows and columns of two levels', async () => {
    const rows = await table((host) => {
      host.groupBy.set(['ward', 'role']);
      host.pivot.set({ columns: ['year', 'quarter'], values: [{ columnId: 'hours' }] });
    });

    const columns = [
      (shift: Shift) => shift.year === 2025 && shift.quarter === 'Q1',
      (shift: Shift) => shift.year === 2025 && shift.quarter === 'Q2',
      (shift: Shift) => shift.year === 2025,
      (shift: Shift) => shift.year === 2026 && shift.quarter === 'Q1',
      (shift: Shift) => shift.year === 2026 && shift.quarter === 'Q2',
      (shift: Shift) => shift.year === 2026,
      () => true,
    ];
    const line = (label: string, isIn: (shift: Shift) => boolean) =>
      [
        `${label} (${SHIFTS.filter(isIn).length})`,
        ...columns.map((isOf) => hoursOf((shift) => isIn(shift) && isOf(shift))),
      ].join(' | ');
    expect(rows).toHaveLength(10);
    expect(rows[0]).toBe(line('A', ({ ward }) => ward === 'A'));
    expect(rows[1]).toBe(line('Doctor', ({ ward, role }) => ward === 'A' && role === 'Doctor'));
    expect(rows[2]).toBe(line('Nurse', ({ ward, role }) => ward === 'A' && role === 'Nurse'));
    expect(rows[3]).toBe(line('B', ({ ward }) => ward === 'B'));
    expect(rows[6]).toBe(line('Blank', ({ ward, role }) => ward === 'B' && role === null));
    expect(rows[9]).toBe('Total | 5 | 12 | 17 | 10 | · | 10 | 27');
  });

  it('counts the rows without a value, and has one column of totals without a field', async () => {
    expect(await table((host) => host.pivot.set({ columns: [], values: [] }))).toEqual([
      'A (3) | 3',
      'B (3) | 3',
      'C (1) | 1',
      'Total | 7',
    ]);
    expect(headers()).toEqual(['Ward', 'Rows']);
  });

  it('has only the last row without row fields', async () => {
    const rows = await table((host) => host.groupBy.set([]));

    expect(rows).toEqual(['Total | 17 | 10 | 27']);
    expect(headers()[0]).toBe('Total');
    expect(document.querySelector('[role=treegrid]')).toBeNull();
  });

  it('has two totals of one column side by side', async () => {
    const rows = await table((host) =>
      host.pivot.set({
        columns: ['year'],
        values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'max' }],
      }),
    );

    expect(rows).toEqual([
      'A (3) | 8 | 5 | 4 | 4 | 12 | 5',
      'B (3) | 2 | 2 | 6 | 6 | 8 | 6',
      'C (1) | 7 | 7 | · | · | 7 | 7',
      'Total | 17 | 7 | 10 | 6 | 27 | 7',
    ]);
    expect(headers()).toContain('2025, Maximum of Hours');
  });

  it('counts the rows that pass the filters, on the columns that are not shown', async () => {
    const { host } = await showPivot((host) => {
      host.sort.set([{ columnId: 'hours', direction: 'desc' }]);
      host.filters.set({ role: { conditions: [{ operator: 'equals', value: 'Nurse' }] } });
    });
    expect(pivotTable()).toEqual([
      'A (2) | 8 | 8',
      'B (1) | 2 | 2',
      'C (1) | 7 | 7',
      'Total | 17 | 17',
    ]);

    host.filters.set({});
    host.quickFilter.set('doctor');
    await settle();
    expect(pivotTable()).toEqual(['A (1) | 4 | 4', 'B (1) | · | ·', 'Total | 4 | 4']);

    host.quickFilter.set('nobody');
    await settle();
    expect(pivotTable()).toEqual([]);
  });

  it('orders the groups by the total of a column, blank last', async () => {
    const { host } = await showPivot();
    headerCell('2025, Sum of Hours').click();
    await settle();
    expect(pivotTable().map((row) => row[0])).toEqual(['B', 'C', 'A', 'T']);
    expect(headerCell('2025, Sum of Hours').getAttribute('aria-sort')).toBe('ascending');

    headerCell('2026, Sum of Hours').click();
    await settle();
    headerCell('2026, Sum of Hours').click();
    await settle();
    expect(pivotTable().map((row) => row[0])).toEqual(['B', 'A', 'C', 'T']);

    host.sort.set([{ columnId: 'pivot:rows', direction: 'desc' }]);
    await settle();
    expect(pivotTable().map((row) => row[0])).toEqual(['C', 'B', 'A', 'T']);
  });

  it('orders the groups of every level', async () => {
    await showPivot((host) => host.groupBy.set(['ward', 'role']));
    headerCell('2026, Sum of Hours').click();
    await settle();
    headerCell('2026, Sum of Hours').click();
    await settle();

    expect(pivotTable().map((row) => row.split(' (')[0])).toEqual([
      ...['B', 'Blank', 'Doctor', 'Nurse'],
      ...['A', 'Doctor', 'Nurse'],
      ...['C', 'Nurse'],
      'Total | 17 | 10 | 27',
    ]);
  });

  it('shows its own columns again without a pivot, and with a component that goes', async () => {
    const { host } = await showPivot((host) => host.groupBy.set([]));
    host.pivot.set(null);
    await settle();
    expect(headers()).toEqual(['Ward', 'Role', 'Year', 'Quarter', 'Hours']);
    expect(pivotTable()).toHaveLength(SHIFTS.length);

    host.pivot.set(BY_YEAR);
    await settle();
    expect(pivotTable()).toHaveLength(1);
    host.hasPivot.set(false);
    await settle();
    expect(pivotTable()).toHaveLength(SHIFTS.length);
    host.hasPivot.set(true);
    await settle();
    expect(pivotTable()).toHaveLength(1);
  });

  it('closes a group of columns to its total', async () => {
    const { host } = await showPivot((host) => {
      host.pivot.set({ columns: ['year', 'quarter'], values: [{ columnId: 'hours' }] });
    });
    expect(pivotTable().at(-1)).toBe('Total | 5 | 12 | 17 | 10 | · | 10 | 27');

    host.openColumnGroups.set({ 'pivot:[["year","2025"]]': false });
    await settle();
    expect(headers()).not.toContain('2025, Q1, Sum of Hours');
    expect(pivotTable().at(-1)).toBe('Total | 17 | 10 | · | 10 | 27');
  });
});

describe('WjGrid: where a pivot is (#888)', () => {
  it('is not pivoted when a server has the rows', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await showPivot((host) => {
      host.groupBy.set([]);
      host.remote.set(remoteShifts());
    });

    expect(headers()).toContain('Role');
    expect(pivotTable()).toHaveLength(SHIFTS.length);
    expect(warn.mock.calls.flat().join()).toContain('"pivot" does nothing');
    warn.mockRestore();
  });

  it('is not pivoted in a tree', async () => {
    const rows = await table((host) => {
      host.groupBy.set([]);
      host.parentId.set(() => undefined);
    });

    expect(rows).toHaveLength(SHIFTS.length);
  });

  it('takes the place of the pinned rows of the app', async () => {
    const { host } = await showPivot((host) => host.pinned.set([{ ...SHIFTS[0], id: 99 }]));
    expect(pivotTable()).toHaveLength(4);

    host.pivot.set(null);
    host.groupBy.set([]);
    await settle();
    expect(pivotTable()).toHaveLength(SHIFTS.length + 1);
  });

  it('follows the rows', async () => {
    const { host } = await showPivot();
    host.rows.update((rows) => [...rows, { ...SHIFTS[6], id: 8, year: 2027, hours: 1 }]);
    await settle();

    expect(headers()).toContain('2027, Sum of Hours');
    expect(pivotTable().at(-1)).toBe('Total | 17 | 10 | 1 | 28');
  });

  describe('opened and closed', () => {
    const twoLevels = (host: PivotHost) => host.groupBy.set(['ward', 'role']);

    it('has a toggle only where there are groups inside', async () => {
      const { host } = await showPivot(twoLevels);
      const ward = cell(2, 0);
      expect(ward.getAttribute('aria-expanded')).toBe('true');
      expect(ward.querySelector('.row-group-toggle')).not.toBeNull();

      ward.querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!.click();
      await settle();
      expect(host.openRowGroups()).toEqual({ '[["ward","A"]]': false });
      const role = cell(4, 0);
      expect(role.textContent).toContain('Doctor');
      expect(role.hasAttribute('aria-expanded')).toBe(false);
      expect(role.querySelector('.row-group-toggle')).toBeNull();

      role.querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!.click();
      await settle();
      expect(host.openRowGroups()).toEqual({ '[["ward","A"]]': false });
      expect(pivotTable()).toHaveLength(8);
    });
  });

  describe('bound', () => {
    it('refuses a second one, and says so', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await showPivot((host) => host.hasSecond.set(true));

      expect(warn.mock.calls.flat().join()).toContain('a second one is bound to this grid');
      expect(pivotTable()).toHaveLength(4);
      warn.mockRestore();
    });

    it('says when `for` is not a grid', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await showPivot((host) => host.target.set({}));

      expect(warn.mock.calls.flat().join()).toContain('`for` is not a wj-grid');
      expect(headers()).toContain('Role');
      warn.mockRestore();
    });
  });

  it('has not too many columns when there are only totals', async () => {
    const { host } = await showPivot((host) => {
      host.maxColumns.set(1);
      host.pivot.set({
        columns: [],
        values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'count' }],
      });
    });

    expect(headers()).toEqual(['Ward', 'Sum of Hours', 'Count of Hours']);
    expect(host.excess).toEqual([]);
  });

  it('knows the groups of columns of the app, and warns of none', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await showPivot((host) => {
      host.columnGroups.set([{ id: 'who', header: 'Who' }]);
      host.columns.update(([ward, role, ...others]) => [
        { ...ward, columnGroup: 'who' },
        { ...role, columnGroup: 'who' },
        ...others,
      ]);
    });

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('makes no columns when they are too many, and tells the app and people', async () => {
    fakeDelays();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { host } = await showPivot((host) => host.maxColumns.set(2));
    await elapse();

    expect(host.excess).toEqual([3]);
    expect(announcement()).toContain('3 columns are too many: at most 2 are shown.');
    expect(warn.mock.calls).toEqual([[expect.stringContaining('3 columns are too many')]]);
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);
    expect(pivotTable().at(-1)).toBe('Total | 27');
    warn.mockRestore();
    TestBed.resetTestingModule();
  });
});
