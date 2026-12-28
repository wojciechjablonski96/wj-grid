import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid-angular';
import { type GroupRow } from '../core/logic/group-rows';
import { resolveColumn } from '../core/logic/resolve-column';
import { textOrder } from '../core/logic/text-order';
import { RowGroups } from './row-groups';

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
  return { groups, viewRows, canGroup, openRowGroups, total, labels };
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
