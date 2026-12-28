import {
  HeaderPlan,
  NO_HEADER_PLAN,
  PlannedColumn,
  PlannedGroup,
  chainOf,
  headerPlan,
  sameHeaderPlan,
} from './column-groups';
import type { WjGridPin } from '../model/wj-grid-column-base';

/** The groups of the CUJs: "Contact" and "Shift", both at the top. */
const GROUPS = new Map<string, PlannedGroup>([
  ['contact', { header: 'Contact', parent: undefined }],
  ['shift', { header: 'Shift', parent: undefined }],
]);

/** A shown column; `group` is its innermost group, `side` its chosen side. */
function col(id: string, group?: string, side: WjGridPin = 'none'): PlannedColumn {
  return { id, columnGroup: group, side };
}

/** The CUJ columns: Name, then Contact (Phone, Email), then Shift (Start, End, Break). */
const CUJ = [
  col('name'),
  col('phone', 'contact'),
  col('email', 'contact'),
  col('start', 'shift'),
  col('end', 'shift'),
  col('break', 'shift'),
];

/** Each group row as text: a group cell as `key@first+span`, a spacer as `-@first+span`. */
function rows(plan: HeaderPlan): string[][] {
  return plan.groupRows.map((row) =>
    row.map((item) => `${item.kind === 'group' ? item.key : '-'}@${item.firstColumn}+${item.span}`),
  );
}

describe('headerPlan', () => {
  it('has the leaf row alone without groups (H = 1)', () => {
    const plan = headerPlan({ columns: [col('a'), col('b')], groups: new Map() });

    expect(plan).toBe(NO_HEADER_PLAN);
    expect(plan.rowCount).toBe(1);
  });

  it('draws one level: a spacer over Name, then Contact and Shift', () => {
    const plan = headerPlan({ columns: CUJ, groups: GROUPS });

    expect(plan.rowCount).toBe(2);
    expect(rows(plan)).toEqual([['-@0+1', 'contact#0@1+2', 'shift#0@3+3']]);
  });

  it('carries the header, the span and the side on each group cell', () => {
    const plan = headerPlan({ columns: CUJ, groups: GROUPS });

    expect(plan.groupRows[0][1]).toEqual({
      kind: 'group',
      groupId: 'contact',
      header: 'Contact',
      key: 'contact#0',
      firstColumn: 1,
      span: 2,
      side: 'none',
      expanded: null,
    });
  });

  it('draws two levels, a group of depth d in header row d', () => {
    const groups = new Map<string, PlannedGroup>([
      ['people', { header: 'People', parent: undefined }],
      ['contact', { header: 'Contact', parent: 'people' }],
    ]);
    const plan = headerPlan({
      columns: [col('name'), col('phone', 'contact'), col('email', 'contact')],
      groups,
    });

    expect(plan.rowCount).toBe(3);
    expect(rows(plan)).toEqual([
      ['-@0+1', 'people#0@1+2'],
      ['-@0+1', 'contact#0@1+2'],
    ]);
  });

  it('draws a group with direct columns and a subgroup as one cell in its row', () => {
    const groups = new Map<string, PlannedGroup>([
      ['people', { header: 'People', parent: undefined }],
      ['contact', { header: 'Contact', parent: 'people' }],
    ]);
    const plan = headerPlan({
      columns: [col('name', 'people'), col('phone', 'contact'), col('email', 'contact')],
      groups,
    });

    expect(rows(plan)).toEqual([['people#0@0+3'], ['-@0+1', 'contact#0@1+2']]);
  });

  it('splits a group whose column was moved away, numbering the fragments in order', () => {
    const plan = headerPlan({
      columns: [
        col('break', 'shift'),
        col('name'),
        col('phone', 'contact'),
        col('email', 'contact'),
        col('start', 'shift'),
        col('end', 'shift'),
      ],
      groups: GROUPS,
    });

    expect(rows(plan)).toEqual([['shift#0@0+1', '-@1+1', 'contact#0@2+2', 'shift#1@4+2']]);
  });

  it('splits a group at a chosen pin side (D7)', () => {
    const plan = headerPlan({
      columns: [
        col('start', 'shift', 'start'),
        col('name'),
        col('phone', 'contact'),
        col('email', 'contact'),
        col('end', 'shift'),
        col('break', 'shift'),
      ],
      groups: GROUPS,
    });

    expect(rows(plan)).toEqual([['shift#0@0+1', '-@1+1', 'contact#0@2+2', 'shift#1@4+2']]);
    expect(plan.groupRows[0][0].side).toBe('start');
    expect(plan.groupRows[0][3].side).toBe('none');
  });

  it('splits a group that runs over both sides even when the columns are adjacent', () => {
    const plan = headerPlan({
      columns: [col('start', 'shift', 'start'), col('end', 'shift')],
      groups: GROUPS,
    });

    expect(rows(plan)).toEqual([['shift#0@0+1', 'shift#1@1+1']]);
  });

  it('ends a spacer at a pin side', () => {
    const plan = headerPlan({
      columns: [col('name', undefined, 'start'), col('note'), col('phone', 'contact')],
      groups: GROUPS,
    });

    expect(rows(plan)).toEqual([['-@0+1', '-@1+1', 'contact#0@2+1']]);
  });

  it('draws no cell for a group whose columns are all hidden', () => {
    const plan = headerPlan({
      columns: [col('name'), col('phone', 'contact'), col('email', 'contact')],
      groups: GROUPS,
    });

    expect(rows(plan)).toEqual([['-@0+1', 'contact#0@1+2']]);
  });

  it('adds no row for a depth with no shown column', () => {
    const groups = new Map<string, PlannedGroup>([
      ...GROUPS,
      ['detail', { header: 'Detail', parent: 'contact' }],
    ]);
    const plan = headerPlan({ columns: [col('name'), col('phone', 'contact')], groups });

    expect(plan.rowCount).toBe(2);
  });

  it('ends the chain at an unknown group or an unknown parent', () => {
    const groups = new Map<string, PlannedGroup>([
      ['contact', { header: 'Contact', parent: 'nowhere' }],
    ]);
    const plan = headerPlan({
      columns: [col('name', 'missing'), col('phone', 'contact')],
      groups,
    });

    expect(rows(plan)).toEqual([['-@0+1', 'contact#0@1+1']]);
  });

  it('cuts a cycle of parents at the first repeated id', () => {
    const groups = new Map<string, PlannedGroup>([
      ['a', { header: 'A', parent: 'b' }],
      ['b', { header: 'B', parent: 'a' }],
    ]);

    expect(chainOf('a', groups)).toEqual(['b', 'a']);
    expect(headerPlan({ columns: [col('x', 'a')], groups }).rowCount).toBe(3);
  });

  it('cuts a group that is its own parent', () => {
    const groups = new Map<string, PlannedGroup>([['a', { header: 'A', parent: 'a' }]]);

    expect(chainOf('a', groups)).toEqual(['a']);
  });
});

describe('headerPlan: collapse (#264, PR 2)', () => {
  it('marks each fragment of a group that collapse applies to, and no other group', () => {
    const plan = headerPlan({
      columns: [col('start', 'shift'), col('name'), col('end', 'shift'), col('phone', 'contact')],
      groups: GROUPS,
      expanded: new Map([['shift', true]]),
    });
    const cells = plan.groupRows[0].flatMap((item) => (item.kind === 'group' ? [item] : []));

    expect(cells.map((cell) => [cell.key, cell.expanded])).toEqual([
      ['shift#0', true],
      ['shift#1', true],
      ['contact#0', null],
    ]);
  });
});

describe('sameHeaderPlan', () => {
  it('compares by value', () => {
    expect(
      sameHeaderPlan(
        headerPlan({ columns: CUJ, groups: GROUPS }),
        headerPlan({ columns: CUJ, groups: GROUPS }),
      ),
    ).toBe(true);
  });

  it('tells a moved, a renamed and a re-sided cell apart', () => {
    const plan = headerPlan({ columns: CUJ, groups: GROUPS });
    const renamed = new Map(GROUPS).set('shift', { header: 'Shifts', parent: undefined });
    const pinned = CUJ.map((column) => ({ ...column, side: 'start' as const }));

    expect(sameHeaderPlan(plan, headerPlan({ columns: CUJ.slice(1), groups: GROUPS }))).toBe(false);
    expect(sameHeaderPlan(plan, headerPlan({ columns: CUJ, groups: renamed }))).toBe(false);
    expect(sameHeaderPlan(plan, headerPlan({ columns: pinned, groups: GROUPS }))).toBe(false);
    expect(sameHeaderPlan(plan, NO_HEADER_PLAN)).toBe(false);
  });

  it('tells a toggled group apart', () => {
    const closed = headerPlan({
      columns: CUJ,
      groups: GROUPS,
      expanded: new Map([['shift', false]]),
    });
    const open = headerPlan({ columns: CUJ, groups: GROUPS, expanded: new Map([['shift', true]]) });

    expect(sameHeaderPlan(closed, open)).toBe(false);
  });
});
