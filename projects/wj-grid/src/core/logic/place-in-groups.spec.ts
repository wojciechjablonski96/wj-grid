import { type GroupLevel, GroupRow, groupPath, groupRows } from './group-rows';
import {
  type GroupContent,
  type RowPlace,
  SentGroup,
  type SentGroups,
  placeInGroups,
} from './place-in-groups';

interface Order {
  readonly id: number;
  readonly country: string;
  readonly status: string;
}

const order = (id: number, country: string, status = 'open'): Order => ({ id, country, status });

type ColumnId = 'country' | 'status';
const COUNTRY = 'country';
const BOTH: readonly ColumnId[] = [COUNTRY, 'status'];

/** The path of a group: `path('Italy')`, or `path('Italy', 'open')`. */
const path = (...keys: readonly string[]): string =>
  groupPath(keys.map((key, index) => ({ columnId: BOTH[index], key })));

const sentGroup = (...keys: readonly string[]): SentGroup =>
  new SentGroup(
    keys.map((key, index) => ({ columnId: BOTH[index], key })),
    0,
    null,
    {},
  );

const content = (part: Partial<GroupContent> = {}): GroupContent => ({
  groups: [],
  blocks: 1,
  total: undefined,
  hasEnded: false,
  isOld: false,
  ...part,
});

/** A row where its own values put it. */
const at = (group: string): RowPlace => ({ group, cameWith: group, now: group });

function place(sent: SentGroups, rows: readonly Order[]) {
  const keys = new Map<string, { path: string }>();
  return placeInGroups(sent, rows, {
    rowKey: ({ id }) => id,
    pathOf: (row) => path(...sent.columnIds.map((id) => row[id as ColumnId])),
    keyFor: (one) => keys.get(one) ?? keys.set(one, { path: one }).get(one)!,
  });
}

/** Each group as its value, its count and the ids of its loaded rows. */
const shown = (groups: readonly GroupRow<Order>[]): readonly unknown[] =>
  groups.map(({ valueKey, count, rows }) => [valueKey, count, rows.map(({ id }) => id)]);

/** Italy with 1200 rows and France with 300. */
const twoCountries = (part: Partial<SentGroups> = {}): SentGroups => ({
  columnIds: [COUNTRY],
  isPivot: false,
  outermost: content({ groups: [sentGroup('Italy'), sentGroup('France')], hasEnded: true }),
  contents: new Map(),
  counts: countsOf(1200, 300),
  places: new Map(),
  ...part,
});

const countsOf = (italy: number, france: number): ReadonlyMap<string, number> =>
  new Map([
    [path('Italy'), italy],
    [path('France'), france],
  ]);

describe('placeInGroups: one level', () => {
  const [one, two] = [order(1, 'Italy'), order(2, 'Italy')];
  /** Two rows of Italy came. */
  const italyRead = twoCountries({
    contents: new Map([[path('Italy'), content()]]),
    places: new Map([
      [1, at(path('Italy'))],
      [2, at(path('Italy'))],
    ]),
  });
  const italyEnded = new Map([[path('Italy'), content({ hasEnded: true })]]);

  it('shows the groups of the server with their counts, also without loaded rows', () => {
    const { groups } = place(twoCountries(), []);
    expect(shown(groups)).toEqual([
      ['Italy', 1200, []],
      ['France', 300, []],
    ]);
    expect(groups[0].isComplete).toBe(false);
  });

  it('has a group once that the server sent twice', () => {
    const outermost = content({ groups: [sentGroup('Italy'), sentGroup('Italy')] });
    expect(place(twoCountries({ outermost }), []).groups).toHaveLength(1);
  });

  it('gives the label and the totals of the server', () => {
    const italy = new SentGroup([{ columnId: COUNTRY, key: 'it' }], 1, 'Italy', { hours: 7 });
    const { groups } = place(twoCountries({ outermost: content({ groups: [italy] }) }), []);
    expect([groups[0].label, groups[0].totals]).toEqual(['Italy', { hours: 7 }]);
  });

  it('keeps a row where the server put it when its values say another group', () => {
    const upper = order(1, 'ITALY');
    const own = path('ITALY');
    const places = new Map([[1, { group: path('Italy'), cameWith: own, now: own }]]);
    const { groups, differing, strays } = place(twoCountries({ places }), [upper]);
    expect(shown(groups)[0]).toEqual(['Italy', 1200, [1]]);
    expect([differing, strays]).toEqual([upper, []]);
  });

  it('takes a draft to its new group, after the rows there, and back when it is discarded', () => {
    const three = order(3, 'France');
    const places = new Map([...italyRead.places, [3, at(path('France'))]]);
    const sent = { ...italyRead, places };
    expect(shown(place(sent, [{ ...one, country: 'France' }, two, three]).groups)).toEqual([
      ['Italy', 1199, [2]],
      ['France', 301, [3, 1]],
    ]);
    expect(shown(place(sent, [one, two, three]).groups)).toEqual([
      ['Italy', 1200, [1, 2]],
      ['France', 300, [3]],
    ]);
  });

  it('counts a draft anew when a newer number of the server comes', () => {
    const sent = { ...italyRead, counts: countsOf(1200, 310) };
    const { groups } = place(sent, [{ ...one, country: 'France' }, two]);
    expect(groups.map(({ count }) => count)).toEqual([1199, 311]);
  });

  it('keeps a changed row in sight while its new group is not there, but does not count it', () => {
    const { groups, strays } = place(italyRead, [{ ...one, country: 'Spain' }, two]);
    expect(shown(groups)[0]).toEqual(['Italy', 1199, [1, 2]]);
    expect(strays).toEqual([]);
  });

  it('leaves out a row that the app added for a group that is not there', () => {
    const added = order(9, 'Spain');
    const { groups, strays } = place(italyRead, [one, added, two]);
    expect(strays).toEqual([added]);
    expect(shown(groups)[0]).toEqual(['Italy', 1200, [1, 2]]);
  });

  it('puts a row that the app added in its group, where the list has it', () => {
    const { groups } = place(italyRead, [one, order(9, 'Italy'), two]);
    expect(groups[0].rows.map(({ id }) => id)).toEqual([1, 9, 2]);
  });

  it('counts the rows there once all are read', () => {
    const [italy] = place({ ...italyRead, contents: italyEnded }, [one, two]).groups;
    expect([italy.count, italy.isComplete]).toEqual([2, true]);
  });

  it('never counts less than the rows there', () => {
    const sent = { ...italyRead, counts: countsOf(1, 300) };
    expect(place(sent, [one, two]).groups[0].count).toBe(2);
  });

  it('leaves out a group that was read to its end with nothing left, not one that counts 0', () => {
    expect(shown(place(twoCountries({ contents: italyEnded }), []).groups)).toEqual([
      ['France', 300, []],
    ]);
    expect(place(twoCountries({ counts: countsOf(0, 300) }), []).groups).toHaveLength(2);
  });
});

describe('placeInGroups: groups in groups', () => {
  const sent: SentGroups = {
    isPivot: false,
    columnIds: BOTH,
    outermost: content({ groups: [sentGroup('Italy'), sentGroup('France')], hasEnded: true }),
    contents: new Map([
      [
        path('Italy'),
        content({ groups: [sentGroup('Italy', 'open'), sentGroup('Italy', 'paid')] }),
      ],
      [path('Italy', 'open'), content({ hasEnded: true })],
    ]),
    counts: new Map([...countsOf(5, 4), [path('Italy', 'open'), 1], [path('Italy', 'paid'), 3]]),
    places: new Map([[1, at(path('Italy', 'open'))]]),
  };

  it('has inner groups in their parent, whose rows are those of all of them', () => {
    const [italy, france] = place(sent, [order(1, 'Italy')]).groups;
    expect(shown(italy.groups)).toEqual([
      ['open', 1, [1]],
      ['paid', 3, []],
    ]);
    expect([italy.rows.length, france.groups]).toEqual([1, []]);
    expect(italy.groups[0].parent).toBe(italy);
    expect([italy.isComplete, italy.groups[0].isComplete]).toEqual([false, true]);
  });

  it('drops the inner group that a change empties, and keeps the count around it', () => {
    const [italy] = place(sent, [order(1, 'Italy', 'paid')]).groups;
    expect([italy.count, shown(italy.groups)]).toEqual([5, [['paid', 4, [1]]]]);
  });

  it('counts a row for a group whose inner groups are not there, and shows it where it was', () => {
    const [italy, france] = place(sent, [order(1, 'France')]).groups;
    expect([italy.count, italy.rows.length, france.count]).toEqual([4, 1, 5]);
  });
});

describe('placeInGroups: with everything loaded', () => {
  /** What a server would have sent, all of it, of the groups that the grid made. */
  function everythingOf(groups: readonly GroupRow<Order>[]): SentGroups {
    const contents = new Map<string, GroupContent>();
    const counts = new Map<string, number>();
    const places = new Map<number, RowPlace>();
    const read = (inner: readonly GroupRow<Order>[], around: readonly string[]): GroupContent => ({
      ...content({ hasEnded: true }),
      groups: inner.map((group) => {
        const steps = [...around, group.valueKey!];
        const { path: own } = group.key;
        counts.set(own, group.count);
        contents.set(own, read(group.groups, steps));
        if (group.groups.length === 0) {
          group.rows.forEach(({ id }) => places.set(id, at(own)));
        }
        return sentGroup(...steps);
      }),
    });
    const outermost = read(groups, []);
    return { isPivot: false, columnIds: BOTH, outermost, contents, counts, places };
  }

  /** The rows of an outer group are here those of each inner one in turn: their order is not used. */
  const idsOf = ({ groups, rows }: GroupRow<Order>): readonly number[] => {
    const ids = rows.map(({ id }) => id);
    return groups.length === 0 ? ids : ids.sort((a, b) => a - b);
  };

  const flat = (groups: readonly GroupRow<Order>[]): readonly unknown[] =>
    groups.flatMap((group) => [
      [group.key.path, group.level, group.count, group.isComplete, idsOf(group)],
      ...flat(group.groups),
    ]);

  it('is what the grid groups by itself', () => {
    let seed = 11;
    const next = (limit: number): number => (seed = (seed * 48271) % 2147483647) % limit;
    const rows = Array.from({ length: 300 }, (_, id) =>
      order(id, ['Italy', 'France', 'Spain'][next(3)], ['open', 'paid'][next(2)]),
    );
    const levels = BOTH.map((columnId): GroupLevel<Order> => ({
      columnId,
      keyOf: (row) => row[columnId],
      order: [
        {
          column: {
            keyOf: ({ valueKey }) => valueKey,
            compare: (a, b) => String(a).localeCompare(String(b)),
          },
          direction: 'asc',
        },
      ],
    }));
    const groups = groupRows(rows, levels, (one) => ({ path: one }));
    expect(flat(place(everythingOf(groups), rows).groups)).toEqual(flat(groups));
  });
});

describe('placeInGroups: a pivot', () => {
  const italy = path('Italy');
  const counts = new Map([
    [italy, 12],
    [path('Italy', 'open'), 5],
    [path('Italy', 'closed'), 7],
  ]);
  const pivot = (hasEnded: boolean): SentGroups => ({
    columnIds: BOTH,
    isPivot: true,
    outermost: content({ groups: [sentGroup('Italy')], hasEnded: true }),
    contents: new Map([
      [
        italy,
        content({ groups: [sentGroup('Italy', 'open'), sentGroup('Italy', 'closed')], hasEnded }),
      ],
    ]),
    counts,
    places: new Map(),
  });

  it('has whole innermost groups, with the count of the server and no rows', () => {
    const [group] = place(pivot(true), []).groups;
    expect(shown([group, ...group.groups])).toEqual([
      ['Italy', 12, []],
      ['open', 5, []],
      ['closed', 7, []],
    ]);
    expect([group, ...group.groups].map(({ isComplete }) => isComplete)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('has outer groups that are complete only when their blocks are there', () => {
    const [group] = place(pivot(false), []).groups;
    expect([group, ...group.groups].map(({ isComplete }) => isComplete)).toEqual([
      false,
      true,
      true,
    ]);
  });
});
