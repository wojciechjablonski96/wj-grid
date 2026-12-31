import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid-angular';
import { GroupRow } from '../core/logic/group-rows';
import { type Pivot, PIVOT_ROWS_ID } from '../core/contracts/pivot-port';
import { resolveColumn } from '../core/logic/resolve-column';
import { withFacts } from '../core/logic/cell-facts';
import { textOrder } from '../core/logic/text-order';
import { type GroupTotal, RowGroups } from './row-groups';

/* The groups of the rows, their labels and their totals (#285, D2, D4, D5), without a grid. */

interface Shift {
  readonly id: number;
  readonly ward?: string | null;
  readonly start?: Date | string;
  readonly hours?: number | null;
  readonly note?: string;
}

function setUp(
  rows: readonly Shift[],
  columns: readonly WjGridColumn<Shift>[],
  groupBy = ['ward'],
  sort: readonly WjGridSortKey[] = [],
) {
  const intl = TestBed.inject(WjGridIntl);
  const viewRows = signal(rows);
  const canGroup = signal(true);
  const openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  const pivot = signal<Pivot<Shift> | null>(null);
  const groups = new RowGroups<Shift>({
    viewRows,
    columns: signal(columns),
    groupBy: signal(groupBy),
    openRowGroups,
    rowGroupsOpenByDefault: signal(true),
    rowGroupFooters: signal(false),
    sortKeys: signal(sort),
    textOrder: signal(textOrder('en')),
    intl,
    rowKey: (row) => row.id,
    canGroup,
    remote: signal(null),
    pivot,
  });
  const total = (group: GroupRow<Shift>, id: string): string =>
    groups.texts.totalText(
      group,
      resolveColumn(
        columns.find((column) => column.id === id)!,
        intl.locale(),
        intl.texts(),
      ),
    );
  const labels = (): string[] => groups.groups().map((group) => groups.texts.labelOf(group));
  return { groups, viewRows, canGroup, openRowGroups, pivot, total, labels };
}

const WARD: WjGridColumn<Shift> = { id: 'ward', header: 'Ward', field: 'ward', groupable: true };
const HOURS: WjGridColumn<Shift> = { id: 'hours', header: 'Hours', field: 'hours', type: 'number' };

describe('RowGroups', () => {
  it('leaves the list of rows as it is without groups, and where it cannot group', () => {
    const rows = [{ id: 1, ward: 'A' }];
    expect(setUp(rows, [WARD], []).groups.items()).toBe(rows);
    const { groups, canGroup } = setUp(rows, [WARD]);
    canGroup.set(false);
    expect(groups.items()).toBe(rows);
  });

  it('calls a group by the format of its column, and dates by their day', () => {
    const format = (value: unknown): string => `Ward ${value}`;
    expect(setUp([{ id: 1, ward: '3' }], [{ ...WARD, format }]).labels()).toEqual(['Ward 3']);
    const start: WjGridColumn<Shift> = {
      id: 'start',
      header: 'Start',
      field: 'start',
      type: 'date',
      groupable: true,
      format: () => '9:30',
    };
    const rows = [
      { id: 1, start: new Date(2026, 0, 5, 9, 30) },
      { id: 2, start: new Date(2026, 0, 5, 14) },
    ];
    expect(setUp(rows, [start], ['start']).labels()).toEqual(['Jan 5, 2026']);
  });

  it('formats a minimum as the row it is from, and a sum as a number', () => {
    const format = (value: unknown, row: Shift): string => `${value} h (${row.id})`;
    const rows = [
      { id: 1, ward: 'A', hours: 1200.5 },
      { id: 2, ward: 'A', hours: 8 },
    ];
    const text = (extra: Partial<WjGridColumn<Shift>>): string => {
      const { groups, total } = setUp(rows, [WARD, { ...HOURS, format, ...extra }]);
      return total(groups.groups()[0], 'hours');
    };
    expect(text({ aggregate: 'min' })).toBe('8 h (2)');
    expect(text({ aggregate: 'sum' })).toBe('1,208.5');
    expect(text({ aggregate: 'count' })).toBe('2');
    expect(text({ aggregate: 'sum', aggregateFormat: (value) => `${value} hours` })).toBe(
      '1208.5 hours',
    );
    expect(text({ aggregate: () => null })).toBe('');
    expect(text({})).toBe('');
  });

  it('orders groups by a maximum, those without one last in both directions', () => {
    const rows = [
      { id: 1, ward: 'A', hours: null },
      { id: 2, ward: 'B', hours: 4 },
      { id: 3, ward: 'C', hours: 9 },
    ];
    const by = (direction: 'asc' | 'desc'): string[] =>
      setUp(
        rows,
        [WARD, { ...HOURS, aggregate: 'max' }],
        ['ward'],
        [{ columnId: 'hours', direction }],
      ).labels();
    expect(by('asc')).toEqual(['B', 'C', 'A']);
    expect(by('desc')).toEqual(['C', 'B', 'A']);
  });

  it('adds up again when the rows change, and asks a total once until then', () => {
    const aggregate = vi.fn((values: readonly unknown[]) => values.length);
    const { groups, total, viewRows } = setUp(
      [{ id: 1, ward: 'A', hours: 2 }],
      [WARD, { ...HOURS, aggregate }],
    );
    expect(total(groups.groups()[0], 'hours')).toBe('1');
    expect(total(groups.groups()[0], 'hours')).toBe('1');
    expect(aggregate).toHaveBeenCalledTimes(1);
    viewRows.update((rows) => [...rows, { id: 2, ward: 'A', hours: 3 }]);
    expect(total(groups.groups()[0], 'hours')).toBe('2');
  });

  it('adds up again when a signal that `value` or `aggregate` reads changes', () => {
    const rate = signal(2);
    const extra = signal(1);
    const { groups, total } = setUp(
      [{ id: 1, ward: 'A', hours: 3 }],
      [
        WARD,
        { id: 'cost', header: 'Cost', value: (row) => row.hours! * rate(), aggregate: 'sum' },
        { ...HOURS, aggregate: ([hours]) => Number(hours) + extra() },
      ],
    );
    const [group] = groups.groups();
    expect([total(group, 'cost'), total(group, 'hours')]).toEqual(['6', '4']);
    rate.set(3);
    extra.set(2);
    expect(groups.groups()[0]).toBe(group);
    expect([total(group, 'cost'), total(group, 'hours')]).toEqual(['9', '5']);
  });

  it('calls a group of dates by their `valueKey`, not by the day of one row', () => {
    const start: WjGridColumn<Shift> = {
      id: 'start',
      header: 'Start',
      field: 'start',
      type: 'date',
      groupable: true,
      valueKey: () => '2026-01',
    };
    const rows = [{ id: 1, start: '2026-01-05' }];
    expect(setUp(rows, [start], ['start']).labels()).toEqual(['2026-01']);
  });

  it('orders numbers of an own total as numbers, in a column of texts too', () => {
    const balance: WjGridColumn<Shift> = {
      id: 'note',
      header: 'Balance',
      field: 'note',
      aggregate: (notes) => Number(notes[0]),
    };
    const rows = [
      { id: 1, ward: 'A', note: '2.5' },
      { id: 2, ward: 'B', note: '-10' },
      { id: 3, ward: 'C', note: '2.25' },
      { id: 4, ward: 'D', note: '-9' },
    ];
    const sort = [{ columnId: 'note', direction: 'asc' as const }];
    expect(setUp(rows, [WARD, balance], ['ward'], sort).labels()).toEqual(['B', 'D', 'C', 'A']);
  });

  it('finds the closed group that stands for a row or a group, and none for what is shown or gone', () => {
    const { groups, openRowGroups } = setUp([{ id: 1, ward: 'A' }], [WARD]);
    const [group] = groups.groups();
    expect(groups.heirOf(1)).toBeNull();
    openRowGroups.set({ [group.key.path]: false });
    expect(groups.heirOf(1)).toBe(group.key);
    expect(groups.heirOf(group.key)).toBeNull();
    expect(groups.heirOf(99)).toBeNull();
  });
});

describe('RowGroups: the total of a group wherever it is shown (#891, D7)', () => {
  const [A, B] = ['A', 'B'];
  const rows = [
    { id: 1, ward: A, hours: 3 },
    { id: 2, ward: A, hours: 4 },
    { id: 3, ward: B, hours: null },
  ];

  function totalOf(column: WjGridColumn<Shift>, given: readonly Shift[], at = 0): GroupTotal {
    const { groups } = setUp(given, [WARD, column]);
    const intl = TestBed.inject(WjGridIntl);
    return groups.totalIn(groups.groups()[at], resolveColumn(column, intl.locale(), intl.texts()));
  }

  it('has the value and the text, of an open group too', () => {
    const total = totalOf({ ...HOURS, aggregate: 'sum' }, rows);

    expect(total.value).toBe(7);
    expect(total.isWrong).toBe(false);
    expect(total.text()).toBe('7');
  });

  it('is a blank without values, and without an `aggregate`', () => {
    const none = totalOf({ ...HOURS, aggregate: 'sum' }, rows, 1);
    expect([none.value, none.isWrong, none.text()]).toEqual([null, false, '']);

    const own = totalOf(HOURS, rows);
    expect([own.value, own.isWrong, own.text()]).toEqual([null, false, '']);
  });

  it('says that a formula in the group is wrong', () => {
    const wrong = withFacts<Shift, WjGridColumn<Shift>>(
      { ...HOURS, aggregate: 'sum' },
      { stored: () => '=1 +', isWrong: ({ id }) => id === 2 },
    );
    const total = totalOf(wrong, rows);

    expect([total.value, total.isWrong]).toEqual([null, true]);
  });
});

describe('RowGroups: in a pivot (#888)', () => {
  const ROLE: WjGridColumn<Shift> = { id: 'note', header: 'Role', field: 'note' };
  const SUM: WjGridColumn<Shift> = { ...HOURS, aggregate: 'sum' };
  const ROWS: readonly Shift[] = [
    { id: 1, ward: 'A', note: 'x', hours: 9 },
    { id: 2, ward: 'B', note: 'x', hours: 4 },
    { id: 3, ward: 'B', note: 'y', hours: 1 },
    { id: 4, ward: 'C', note: 'y', hours: 7 },
  ];

  /** The hours of the rows whose role is x, under the id `x`: ward C has none. */
  function pivotOf(): Pivot<Shift> {
    const intl = TestBed.inject(WjGridIntl);
    const made = resolveColumn({ ...SUM, id: 'x' }, intl.locale(), intl.texts());
    const cells = new Map<GroupRow<Shift>, GroupRow<Shift> | null>();
    const cellGroup = (group: GroupRow<Shift>): GroupRow<Shift> | null => {
      const rows = group.rows.filter(({ note }) => note === 'x');
      const cell = rows.length > 0 ? new GroupRow({ path: 'x' }, 'note', 'x', null, rows) : null;
      cells.set(group, cells.get(group) ?? cell);
      return cells.get(group)!;
    };
    return { cellColumns: signal(new Map([['x', made]])), cellGroup } as unknown as Pivot<Shift>;
  }

  function setUpPivot(sort: readonly WjGridSortKey[] = [], groupBy = ['ward', 'note']) {
    const given = setUp(ROWS, [WARD, { ...ROLE, groupable: true }, SUM], groupBy, sort);
    given.pivot.set(pivotOf());
    return given;
  }

  it('has no row of the app, and its innermost groups never open', () => {
    const { groups, openRowGroups } = setUpPivot();
    const [ward] = groups.groups();
    const inner = ward.groups[0];
    openRowGroups.set({ [inner.key.path]: true });

    expect(groups.canOpen(ward)).toBe(true);
    expect(groups.canOpen(inner)).toBe(false);
    expect(groups.isOpen(inner)).toBe(false);
    expect(groups.items().every((item) => item instanceof GroupRow)).toBe(true);
    expect(groups.allItems()).toHaveLength(7);
  });

  it('shows nothing without a column to group by', () => {
    const { groups } = setUpPivot([], []);
    expect(groups.items()).toEqual([]);
    expect(groups.allItems()).toEqual([]);
  });

  it('shows the total of the rows of a made column, and nothing where there are none', () => {
    const { groups, pivot } = setUpPivot();
    const column = pivot()!.cellColumns().get('x')!;
    const cells = groups.groups().map((group) => groups.shownTotal(group, column));
    expect(cells).toEqual(['9', '4', '']);
    expect(groups.totalCell(groups.groups()[1], column)).toMatchObject({ text: '4', value: 4 });
    expect(groups.totalCell(groups.groups()[2], column)).toEqual({ text: '' });
  });

  it('orders the groups by a made column, those without rows last in both directions', () => {
    const by = (columnId: string, direction: 'asc' | 'desc'): string[] =>
      setUpPivot([{ columnId, direction }]).labels();
    expect(by('x', 'asc')).toEqual(['B', 'A', 'C']);
    expect(by('x', 'desc')).toEqual(['A', 'B', 'C']);
  });

  it('orders the groups of every level by the first column', () => {
    const { groups, labels } = setUpPivot([{ columnId: PIVOT_ROWS_ID, direction: 'desc' }]);
    expect(labels()).toEqual(['C', 'B', 'A']);
    expect(groups.groups()[1].groups.map((group) => groups.texts.labelOf(group))).toEqual([
      'y',
      'x',
    ]);
  });
});
