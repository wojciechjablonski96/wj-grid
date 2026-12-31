import type { WjGridColumnBase, WjGridShowWhen } from '../model/wj-grid-column-base';
import {
  NestedGroup,
  collapseStates,
  emptyStates,
  hidingGroups,
  sameStates,
  showConditions,
} from './group-collapse';

type Column = WjGridColumnBase<unknown>;
type Groups = Readonly<Record<string, NestedGroup>>;

const column = (id: string, extra: Partial<Column> = {}): Column => ({ id, header: id, ...extra });

/** The states of the groups that collapse applies to, all closed but those of `open`. */
function statesOf(
  columns: readonly Column[],
  groups: Groups,
  { visibility = {}, alwaysShown = 'name', open = [] as readonly string[] } = {},
): ReadonlyMap<string, boolean> {
  const conditions = showConditions(columns, new Map(Object.entries(groups)));
  return collapseStates(columns, alwaysShown, visibility, conditions, (id) => open.includes(id));
}

/** The columns the states of the groups hide, each with the groups that hide it. */
function hiddenBy(
  columns: readonly Column[],
  groups: Groups,
  open: readonly string[],
): Record<string, string[]> {
  const conditions = showConditions(columns, new Map(Object.entries(groups)));
  const states = statesOf(columns, groups, { open });
  const hiding = hidingGroups(conditions, 'name', states);
  return Object.fromEntries(
    [...hiding].map(([id, each]) => [id, each.map(({ groupId }) => groupId)]),
  );
}

describe('the groups of columns that close (#264, PR 2)', () => {
  /** CUJ 5: Name, then "Shift" over Start and End (open), Break (always), Hours (closed). */
  const SHIFT = [
    column('name'),
    column('start', { columnGroup: 'shift', showWhen: 'open', hideable: true }),
    column('end', { columnGroup: 'shift', showWhen: 'open', hideable: true }),
    column('break', { columnGroup: 'shift', hideable: true }),
    column('hours', { columnGroup: 'shift', showWhen: 'closed', hideable: true }),
  ];
  const GROUPS: Groups = { shift: {} };

  it('holds a declared collapsible group with its state', () => {
    expect(statesOf(SHIFT, GROUPS)).toEqual(new Map([['shift', false]]));
    expect(statesOf(SHIFT, GROUPS, { open: ['shift'] })).toEqual(new Map([['shift', true]]));
  });

  it('leaves out a group whose columns all show always, or an undeclared group', () => {
    const plain = SHIFT.map((source) => ({ ...source, showWhen: undefined }));

    expect(statesOf(plain, GROUPS).size).toBe(0);
    expect(statesOf(SHIFT, {}).size).toBe(0);
  });

  it('leaves out a group the closed state would empty (CUJ 6)', () => {
    expect(statesOf(SHIFT, GROUPS, { visibility: { break: false, hours: false } }).size).toBe(0);
    expect(statesOf(SHIFT, GROUPS, { visibility: { break: false } }).size).toBe(1);
  });

  it('leaves out a group the open state would empty, the symmetric case', () => {
    const visibility = { start: false, end: false, break: false };

    expect(statesOf(SHIFT, GROUPS, { visibility }).size).toBe(0);
  });

  it('ignores hideBelow, so the width never changes it', () => {
    const narrow = SHIFT.map((source) =>
      source.id === 'hours' || source.id === 'break' ? { ...source, hideBelow: 100 } : source,
    );

    expect(statesOf(narrow, GROUPS).size).toBe(1);
  });

  it('counts the always-shown column as shown in both states, never as a reason', () => {
    const withName = SHIFT.map((source) =>
      source.id === 'name' ? { ...source, columnGroup: 'shift' } : source,
    );
    const onlyName = [
      column('name', { columnGroup: 'shift', showWhen: 'open' }),
      column('note', { columnGroup: 'shift' }),
    ];
    const visibility = { start: false, end: false, break: false };

    expect(statesOf(withName, GROUPS, { visibility }).size).toBe(1);
    expect(statesOf(onlyName, GROUPS).size).toBe(0);
  });

  it('hides the columns that do not match the state', () => {
    expect(hiddenBy(SHIFT, GROUPS, [])).toEqual({ start: ['shift'], end: ['shift'] });
    expect(hiddenBy(SHIFT, GROUPS, ['shift'])).toEqual({ hours: ['shift'] });
  });

  it('never hides the always-shown column', () => {
    const columns = [column('name', { columnGroup: 'shift', showWhen: 'open' }), ...SHIFT.slice(1)];

    expect(hiddenBy(columns, GROUPS, [])).not.toHaveProperty('name');
  });

  it('sameStates compares by value', () => {
    expect(sameStates(new Map([['a', true]]), new Map([['a', true]]))).toBe(true);
    expect(sameStates(new Map([['a', true]]), new Map([['a', false]]))).toBe(false);
    expect(sameStates(new Map([['a', true]]), new Map())).toBe(false);
  });
});

describe('a group that closes with the one around it (#888, D8)', () => {
  /** A year over its quarters and its total; each quarter over its months and its total. */
  const YEAR = [
    column('name'),
    column('jan', { columnGroup: 'q1', showWhen: 'open', hideable: true }),
    column('feb', { columnGroup: 'q1', showWhen: 'open', hideable: true }),
    column('q1-total', { columnGroup: 'q1', showWhen: 'closed', hideable: true }),
    column('apr', { columnGroup: 'q2', hideable: true }),
    column('year-total', { columnGroup: 'year', showWhen: 'closed', hideable: true }),
  ];
  const GROUPS: Groups = {
    year: {},
    q1: { parent: 'year', showWhen: 'open' },
    q2: { parent: 'year', showWhen: 'open' },
  };

  it.each<{ open: string[]; hidden: Record<string, string[]> }>([
    {
      open: [],
      hidden: { jan: ['q1', 'year'], feb: ['q1', 'year'], 'q1-total': ['year'], apr: ['year'] },
    },
    {
      open: ['q1'],
      hidden: { jan: ['year'], feb: ['year'], 'q1-total': ['q1', 'year'], apr: ['year'] },
    },
    { open: ['year'], hidden: { jan: ['q1'], feb: ['q1'], 'year-total': ['year'] } },
    { open: ['year', 'q1'], hidden: { 'q1-total': ['q1'], 'year-total': ['year'] } },
  ])('with $open open, each column is hidden by any group around it', ({ open, hidden }) => {
    expect(hiddenBy(YEAR, GROUPS, open)).toEqual(hidden);
  });

  it('reaches the columns two groups further in', () => {
    const columns = [
      column('day', { columnGroup: 'month' }),
      column('total', { columnGroup: 'year', showWhen: 'closed' }),
    ];
    const groups: Groups = {
      year: {},
      quarter: { parent: 'year', showWhen: 'open' },
      month: { parent: 'quarter' },
    };

    expect(hiddenBy(columns, groups, [])).toEqual({ day: ['year'] });
    expect(hiddenBy(columns, groups, ['year'])).toEqual({ total: ['year'] });
  });

  it('counts a child group as shown while one column in it is not hidden by the user', () => {
    const closing = YEAR.filter(({ id }) => id !== 'year-total');
    const groups: Groups = { ...GROUPS, q2: { parent: 'year', showWhen: 'closed' } };

    expect(statesOf(closing, groups).get('year')).toBe(false);
    expect(statesOf(closing, groups, { visibility: { apr: false } }).has('year')).toBe(false);
  });

  it('does not close a group that would be left empty', () => {
    const withoutTotal = YEAR.filter(({ id }) => id !== 'year-total');

    expect(statesOf(withoutTotal, GROUPS).has('year')).toBe(false);
    expect(hiddenBy(withoutTotal, GROUPS, ['q1'])).toEqual({ 'q1-total': ['q1'] });
  });

  it('keeps the always-shown column of a child group, which is then never empty', () => {
    const columns = [
      column('name', { columnGroup: 'q1' }),
      column('jan', { columnGroup: 'q1' }),
      column('apr', { columnGroup: 'q2' }),
    ];

    expect(hiddenBy(columns, GROUPS, [])).toEqual({ jan: ['year'], apr: ['year'] });
  });

  it('gives no toggle for a child group with the always-shown column alone', () => {
    const columns = [column('name', { columnGroup: 'q1' }), column('jan', { columnGroup: 'year' })];

    expect(statesOf(columns, GROUPS).size).toBe(0);
  });

  it('leaves child groups out of a group none of them closes with, as before', () => {
    const columns = [
      column('note', { columnGroup: 'year', showWhen: 'open' }),
      column('jan', { columnGroup: 'q1' }),
    ];

    expect(statesOf(columns, { year: {}, q1: { parent: 'year' } }).size).toBe(0);
    expect(
      statesOf([...columns, column('sum', { columnGroup: 'year' })], {
        year: {},
        q1: { parent: 'year' },
      }).size,
    ).toBe(1);
  });

  it.each<{ why: string; groups: Groups }>([
    { why: 'no parent', groups: { year: {}, q1: { showWhen: 'open' } } },
    { why: 'an unknown parent', groups: { year: {}, q1: { parent: 'x', showWhen: 'open' } } },
    {
      why: 'a circle of parents',
      groups: {
        year: { parent: 'q1', showWhen: 'open' },
        q1: { parent: 'year', showWhen: 'open' },
      },
    },
    { why: 'itself as its parent', groups: { year: {}, q1: { parent: 'q1', showWhen: 'open' } } },
  ])('is always shown with $why', ({ groups }) => {
    const columns = [
      column('jan', { columnGroup: 'q1' }),
      column('total', { columnGroup: 'year' }),
    ];

    expect(statesOf(columns, groups).size).toBe(0);
  });

  it('closes with a group of a circle, when it is not in the circle itself', () => {
    const columns = [
      column('jan', { columnGroup: 'q1' }),
      column('total', { columnGroup: 'year' }),
    ];
    const groups: Groups = {
      year: { parent: 'other' },
      other: { parent: 'year' },
      q1: { parent: 'year', showWhen: 'open' },
    };

    expect(hiddenBy(columns, groups, [])).toEqual({ jan: ['year'] });
  });
});

describe('emptyStates', () => {
  const inGroup = (id: string, columnGroup: string, showWhen?: WjGridShowWhen): Column =>
    column(id, { columnGroup, showWhen });
  const emptyOf = (columns: readonly Column[], groups: Groups): [string, string][] => [
    ...emptyStates(columns, 'name', showConditions(columns, new Map(Object.entries(groups)))),
  ];

  it('finds the state that would show no column of a group, whatever the user hides', () => {
    expect(emptyOf([inGroup('start', 'shift', 'open')], { shift: {} })).toEqual([
      ['shift', 'closed'],
    ]);
    expect(emptyOf([inGroup('hours', 'shift', 'closed')], { shift: {} })).toEqual([
      ['shift', 'open'],
    ]);
    expect(
      emptyOf([inGroup('start', 'shift', 'open'), inGroup('hours', 'shift', 'closed')], {
        shift: {},
      }),
    ).toEqual([]);
  });

  it('counts the child groups that close with it', () => {
    const groups: Groups = { year: {}, q1: { parent: 'year', showWhen: 'open' } };

    expect(emptyOf([inGroup('jan', 'q1')], groups)).toEqual([['year', 'closed']]);
    expect(emptyOf([inGroup('jan', 'q1'), inGroup('total', 'year')], groups)).toEqual([]);
  });
});
