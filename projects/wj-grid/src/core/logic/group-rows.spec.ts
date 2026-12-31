import {
  type GroupKey,
  type GroupLevel,
  GroupRow,
  appRowsOf,
  groupRows,
  isAppRow,
  isGap,
  shownItems,
} from './group-rows';
import { GroupFooter } from './group-footer';
import { GroupGap } from './group-gap';
import { rowTree } from './row-tree';
import type { SortSpec } from './sort-rows';
import { TreeGap } from './tree-gap';

interface Shift {
  readonly id: number;
  readonly ward: string | null;
  readonly role: string;
  readonly hours: number;
}

const shift = (id: number, ward: string | null, role = 'nurse', hours = 1): Shift => ({
  id,
  ward,
  role,
  hours,
});

const compareTexts = (a: unknown, b: unknown): number => String(a).localeCompare(String(b));
const byValue: SortSpec<GroupRow<Shift>> = {
  column: { keyOf: ({ valueKey }) => valueKey ?? 'zz', compare: compareTexts },
  direction: 'asc',
};
const WARD: GroupLevel<Shift> = { columnId: 'ward', keyOf: ({ ward }) => ward, order: [byValue] };
const ROLE: GroupLevel<Shift> = { columnId: 'role', keyOf: ({ role }) => role, order: [byValue] };

const keys = new Map<string, GroupKey>();
function keyFor(path: string): GroupKey {
  const key = keys.get(path) ?? { path };
  keys.set(path, key);
  return key;
}

const group = (
  rows: readonly Shift[],
  ...levels: GroupLevel<Shift>[]
): readonly GroupRow<Shift>[] => groupRows(rows, levels, keyFor);

/** The path of a group: its ward, or its ward and role. */
const path = (ward: string | null, role?: string): string =>
  JSON.stringify(
    role === undefined
      ? [['ward', ward]]
      : [
          ['ward', ward],
          ['role', role],
        ],
  );

/** Group rows as their path, rows as their id. */
const shown = (
  groups: readonly GroupRow<Shift>[],
  isOpen: (group: GroupRow<Shift>) => boolean = () => true,
): readonly (string | number)[] =>
  shownItems(groups, isOpen).map((item) => (isAppRow(item) ? item.id : item.key.path));

describe('the displayed rows', () => {
  const row = shift(1, 'A');
  const [ward] = group([row], WARD);
  const links = { parents: new Map([[1, null]]), circular: [] };
  const [node] = rowTree([row], ({ id }) => id, links).roots;
  const treeGap = new TreeGap(keyFor('rest'), node);
  const groupGap = new GroupGap(keyFor('gap'), ward);
  const end = new GroupFooter(keyFor('end'), ward);

  it('are of the app but for groups and what stands for missing rows', () => {
    expect(appRowsOf([ward, row, groupGap, end, treeGap])).toEqual([row]);
  });

  it('know what stands for missing rows', () => {
    const items = [ward, row, groupGap, end, treeGap, undefined];
    expect(items.filter((item) => isGap(item))).toEqual([groupGap, treeGap]);
  });
});

describe('groupRows', () => {
  const ROWS = [
    shift(1, 'B', 'nurse'),
    shift(2, 'A', 'cook'),
    shift(3, null),
    shift(4, 'A', 'nurse'),
    shift(5, 'B', 'cook'),
    shift(6, 'A', 'cook'),
  ];

  it('orders the groups, and keeps the order of the rows in each', () => {
    expect(shown(group(ROWS, WARD))).toEqual([path('A'), 2, 4, 6, path('B'), 1, 5, path(null), 3]);
  });

  it('groups in groups', () => {
    const groups = group(ROWS, WARD, ROLE);
    expect(shown(groups).slice(0, 6)).toEqual([
      path('A'),
      path('A', 'cook'),
      2,
      6,
      path('A', 'nurse'),
      4,
    ]);
    const [inner] = groups[0].groups;
    expect([inner.level, inner.columnId, inner.valueKey]).toEqual([2, 'role', 'cook']);
    expect(inner.parent).toBe(groups[0]);
    expect(groups[0].rows.map(({ id }) => id)).toEqual([2, 4, 6]);
  });

  it('shows only the group row of what is closed', () => {
    const groups = group(ROWS, WARD, ROLE);
    expect(shown(groups, ({ key }) => key.path !== path('A')).slice(0, 2)).toEqual([
      path('A'),
      path('B'),
    ]);
    expect(shown(groups, ({ level }) => level === 1).slice(0, 3)).toEqual([
      path('A'),
      path('A', 'cook'),
      path('A', 'nurse'),
    ]);
  });

  it('gives groups of the same value in two columns their own keys', () => {
    const byRole = groupRows([shift(1, 'A', 'A')], [ROLE], keyFor);
    const byWard = groupRows([shift(1, 'A', 'A')], [WARD], keyFor);
    expect(byRole[0].key).not.toBe(byWard[0].key);
  });

  it('tells a blank from the text "null", and gives a path the same key each time', () => {
    const rows = [shift(1, null), shift(2, 'null')];
    const [first, second] = group(rows, WARD);
    expect(first.key).not.toBe(second.key);
    expect(group(rows, WARD)[0].key).toBe(first.key);
  });

  it('orders groups by what the app sorts by, such as a total', () => {
    const hours: SortSpec<GroupRow<Shift>> = {
      column: {
        keyOf: ({ rows }) => rows.reduce((sum, row) => sum + row.hours, 0),
        compare: (a, b) => Number(a) - Number(b),
      },
      direction: 'desc',
    };
    const rows = [shift(1, 'A', 'x', 2), shift(2, 'B', 'x', 9), shift(3, 'C', 'x', 2)];
    const groups = group(rows, { ...WARD, order: [hours, byValue] });
    expect(groups.map(({ valueKey }) => valueKey)).toEqual(['B', 'A', 'C']);
  });

  it('has each row once, in its group, as a naive grouping of random rows', () => {
    let seed = 7;
    const next = (limit: number): number => (seed = (seed * 48271) % 2147483647) % limit;
    const rows = Array.from({ length: 500 }, (_, id) =>
      shift(id, [null, 'A', 'B', 'C'][next(4)], ['x', 'y', 'z'][next(3)]),
    );
    const groups = group(rows, WARD, ROLE);
    const naive = ['A', 'B', 'C', null].flatMap((ward) =>
      ['x', 'y', 'z'].flatMap((role) =>
        rows.filter((row) => row.ward === ward && row.role === role),
      ),
    );
    expect(shownItems(groups, () => true).filter((item) => !(item instanceof GroupRow))).toEqual(
      naive,
    );
  });
});
