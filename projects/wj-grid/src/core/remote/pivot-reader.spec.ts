import type { PivotQuestion, RemoteView } from '../contracts/remote-port';
import { groupPath } from '../logic/group-rows';
import { SentGroup } from '../logic/place-in-groups';
import { pivotColumnId } from '../logic/pivot-ids';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import type { WjGridPivotPage, WjGridPivotRequest } from '../model/wj-grid-remote-pivot';
import { PivotAnswers } from './pivot-answers';
import type { PivotColumns } from './pivot-columns';
import { PivotReader } from './pivot-reader';
import type { RemoteBlock } from './remote-reader';

/* What `loadPivot` is asked for, and what is taken of its answers (#889, D2, D3 and D11). */

const PIVOT: PivotQuestion = {
  columns: ['year', 'quarter'],
  values: [
    { columnId: 'hours', chosen: null, aggregate: 'sum' },
    { columnId: 'cost', chosen: 'max', aggregate: 'max' },
  ],
  sort: { direction: 'desc', by: { path: ['2025'], value: 1 } },
  maxPaths: 10,
};

const VIEW = {
  page: 2,
  size: 10,
  isList: false,
  sort: [{ columnId: 'id', direction: 'asc' }],
  filters: {},
  combinedFilter: null,
  quickFilter: 'a',
  params: { unit: 7 },
  groupBy: ['ward', 'role'],
  aggregates: {},
  pivot: PIVOT,
} as RemoteView;

const WARD_A: readonly WjGridGroupStep[] = [{ columnId: 'ward', key: 'A' }];

/** All the rows: 2025 with two quarters, then 2026 with one. */
const ALL_ROWS: WjGridPivotPage = {
  groups: [
    {
      key: null,
      count: 7,
      totals: [27, 90],
      cells: [
        { path: ['2025'], totals: [17, 90] },
        { path: ['2025', 'Q2'], label: 'Spring', totals: [9, 90] },
        { path: ['2025', 'Q1'], totals: [8, 40] },
        { path: ['2026'], totals: [10, 50] },
        { path: ['2026', null], totals: [10, 50] },
      ],
    },
  ],
};

const GROUPS: WjGridPivotPage = {
  total: 24,
  groups: [
    {
      key: 'A',
      label: 'Ward A',
      count: 4,
      totals: [19, 90],
      cells: [
        { path: ['2025'], totals: [9, 90] },
        { path: ['2025', 'Q2'], totals: [9, 90] },
      ],
    },
  ],
};

/** The id of a made column: `idOf(['2025'], 0)` is the first value in 2025. */
function idOf(keys: readonly (string | null)[], value: number): string {
  const steps = keys.map((key, index) => ({ columnId: PIVOT.columns[index], key }));
  const { columnId, chosen } = PIVOT.values[value];
  return pivotColumnId(groupPath(steps), columnId, chosen);
}

interface Setup {
  readonly requests: WjGridPivotRequest<unknown>[];
  readonly blocks: RemoteBlock<unknown>[];
  readonly errors: unknown[];
  readonly aborted: (string | null)[];
  readonly answers: PivotAnswers;
  read(part: {
    readonly view?: Partial<RemoteView>;
    readonly group?: readonly WjGridGroupStep[];
    readonly columns?: 'ask' | PivotColumns;
  }): Promise<() => void>;
}

/** A server that answers by what is asked: all the rows, or groups. */
function setUp(answerOf: (request: WjGridPivotRequest<unknown>) => unknown = byColumn()): Setup {
  const requests: WjGridPivotRequest<unknown>[] = [];
  const aborted: (string | null)[] = [];
  const blocks: RemoteBlock<unknown>[] = [];
  const errors: unknown[] = [];
  const answers = new PivotAnswers();
  const reader = new PivotReader<unknown, unknown>(
    {
      load: () => Promise.resolve({ rows: ['a row'] }),
      loadGroups: () => Promise.resolve({ groups: [{ key: 'plain', count: 1 }] }),
      loadPivot: (request, signal) => {
        requests.push(request);
        signal.addEventListener('abort', () => aborted.push(request.columnId));
        return answerOf(request) as Promise<WjGridPivotPage>;
      },
    },
    answers,
  );
  const read: Setup['read'] = async ({ view, group = [], columns }) => {
    const giveUp = reader.read(
      {
        view: { ...VIEW, ...view },
        content: group.length > 0 ? groupPath(group) : null,
        page: 2,
        size: 10,
        columns,
      },
      { next: (block) => blocks.push(block), error: (reason) => errors.push(reason) },
    );
    for (let turn = 0; turn < 4; turn++) {
      await Promise.resolve();
    }
    return giveUp;
  };
  return { requests, blocks, errors, aborted, answers, read };
}

function byColumn(all: unknown = ALL_ROWS, groups: unknown = GROUPS) {
  return ({ columnId }: WjGridPivotRequest<unknown>): unknown =>
    Promise.resolve(columnId === null ? all : groups);
}

/** A server whose answer for all the rows is this one, with one group. */
const withAll = (group: object): Setup =>
  setUp(byColumn({ groups: [{ key: null, count: 7, totals: [27, 90], ...group }] }));

/** Reads the columns only, and gives what came of them. */
async function columnsOf(setup: Setup, pivot = PIVOT) {
  await setup.read({ view: { groupBy: [], pivot }, columns: 'ask' });
  expect(setup.errors).toEqual([]);
  return setup.blocks[0].columns!;
}

const warnings = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

afterEach(() => vi.restoreAllMocks());

describe('PivotReader: what is asked', () => {
  const rest = { filters: {}, combinedFilter: null, quickFilter: 'a', params: { unit: 7 } };
  const asked = {
    ...rest,
    group: [],
    pivotColumns: ['year', 'quarter'],
    values: [
      { columnId: 'hours', aggregate: 'sum' },
      { columnId: 'cost', aggregate: 'max' },
    ],
    maxPaths: 10,
  };

  it('is all the rows and a block of the outermost groups', async () => {
    const { requests, read } = setUp();
    await read({ columns: 'ask' });
    expect(requests).toEqual([
      { ...asked, pageIndex: 0, pageSize: 1, columnId: null, sort: null },
      { ...asked, pageIndex: 2, pageSize: 10, columnId: 'ward', sort: PIVOT.sort },
    ]);
  });

  it('is only the groups when the columns are known, and those in a group', async () => {
    const { requests, blocks, answers, read } = setUp();
    await read({ columns: 'ask' });
    answers.place(VIEW, blocks[0].columns);
    requests.length = 0;
    await read({});
    await read({ group: WARD_A });
    expect(requests.map(({ columnId, group }) => [columnId, group])).toEqual([
      ['ward', []],
      ['role', WARD_A],
    ]);
  });

  it('is only all the rows without row fields, and then nothing', async () => {
    const { requests, blocks, answers, read } = setUp();
    const view = { groupBy: [] };
    await read({ view, columns: 'ask' });
    expect(requests.map(({ columnId }) => columnId)).toEqual([null]);
    expect(blocks[0]).toMatchObject({ entries: [], total: 0, rowCount: 7 });
    answers.place({ ...VIEW, ...view }, blocks[0].columns);
    await read({ view });
    expect(requests).toHaveLength(1);
    expect(blocks[1]).toMatchObject({ entries: [], total: 0, rowCount: 7 });
  });

  it('is rows or groups as before without a pivot', async () => {
    const { requests, blocks, read } = setUp();
    await read({ view: { pivot: null }, columns: 'ask' });
    await read({ view: { pivot: null, groupBy: [] } });
    expect(requests).toEqual([]);
    expect(blocks[0].entries).toEqual([expect.objectContaining({ count: 1 })]);
    expect(blocks[1].entries).toEqual(['a row']);
  });
});

describe('PivotReader: the columns', () => {
  it('are in the order of the answer, with their labels, inside each other', async () => {
    const { roots, pathCount, total } = await columnsOf(setUp());
    const shown = roots.map(({ valueKey, columnId, groups }) => [
      columnId,
      valueKey,
      groups.map((inner) => [inner.columnId, inner.valueKey, inner.label, inner.parent?.valueKey]),
    ]);
    expect(shown).toEqual([
      [
        'year',
        '2025',
        [
          ['quarter', 'Q2', 'Spring', '2025'],
          ['quarter', 'Q1', null, '2025'],
        ],
      ],
      ['year', '2026', [['quarter', null, null, '2026']]],
    ]);
    expect(roots[0].groups[0].key.path).toBe('[["year","2025"],["quarter","Q2"]]');
    expect(pathCount).toBe(5);
    expect(total.count).toBe(7);
    expect(total.totals).toMatchObject({ [idOf([], 0)]: 27, [idOf(['2025', 'Q1'], 1)]: 40 });
  });

  it('come with the label of an outer path that is after its inner ones', async () => {
    const cells = [
      { path: ['2025', 'Q1'], totals: [1, 1] },
      { path: ['2025'], label: 'Last year', totals: [1, 1] },
    ];
    const { roots } = await columnsOf(withAll({ cells }));
    expect([roots[0].label, roots[0].groups[0].parent]).toEqual(['Last year', roots[0]]);
  });

  it('read keys that are numbers or booleans as their text', async () => {
    const cells = [{ path: [2025, true], totals: [1, 1] }];
    warnings();
    const { roots, total } = await columnsOf(withAll({ cells }));
    expect([roots[0].valueKey, roots[0].groups[0].valueKey]).toEqual(['2025', 'true']);
    expect(total.totals![idOf(['2025', 'true'], 0)]).toBe(1);
  });

  it('leave out an empty path, one that is too long and one that came before', async () => {
    const cells = [
      { path: [], totals: [99, 99] },
      { path: ['2025', 'Q1', 'May'], totals: [99, 99] },
      { path: ['2025'], label: 'First', totals: [1, 2] },
      { path: ['2025'], label: 'Second', totals: [99, 99] },
    ];
    const { roots, pathCount, total } = await columnsOf(withAll({ cells }));
    expect([pathCount, roots.length, roots[0].label]).toEqual([1, 1, 'First']);
    expect(total.totals).toEqual({
      [idOf([], 0)]: 27,
      [idOf([], 1)]: 90,
      [idOf(['2025'], 0)]: 1,
      [idOf(['2025'], 1)]: 2,
    });
  });

  it('have a header for an outer path without a cell, and warn of it once', async () => {
    const warn = warnings();
    const cells = [
      { path: ['2025', 'Q1'], totals: [1, 1] },
      { path: ['2026', 'Q1'], totals: [1, 1] },
    ];
    const { roots, pathCount, total } = await columnsOf(withAll({ cells }));
    expect(roots.map(({ valueKey }) => valueKey)).toEqual(['2025', '2026']);
    expect(pathCount).toBe(4);
    expect(total.totals).not.toHaveProperty([idOf(['2025'], 0)]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`["2025"]`'));
  });

  it.each([
    ['its number is there instead of the cells', { pathCount: 900 }, 900],
    ['the cells came anyway', {}, 5],
  ])('are none when there are too many: %s', async (_, part, pathCount) => {
    const [all] = ALL_ROWS.groups;
    const group = 'pathCount' in part ? { ...all, cells: undefined } : all;
    const setup = setUp(byColumn({ groups: [group], ...part }));
    const columns = await columnsOf(setup, { ...PIVOT, maxPaths: 4 });
    expect(columns).toMatchObject({ roots: [], pathCount });
    expect(columns.total.totals).toEqual({ [idOf([], 0)]: 27, [idOf([], 1)]: 90 });
  });

  it('are none, with no rows, when no row passes', async () => {
    const empty = { roots: [], pathCount: 0, total: { count: 0, totals: {} } };
    expect(await columnsOf(setUp(byColumn({ groups: [] })))).toMatchObject(empty);
    expect(await columnsOf(withAll({ count: 0, totals: [] }))).toMatchObject({ pathCount: 0 });
  });

  it('need no cells without column fields', async () => {
    const columns = await columnsOf(withAll({}), { ...PIVOT, columns: [] });
    expect(columns).toMatchObject({ roots: [], pathCount: 0 });
  });
});

describe('PivotReader: the groups', () => {
  it('have their cells among the totals, under the made ids', async () => {
    const { blocks, read } = setUp();
    await read({ columns: 'ask' });
    const [block] = blocks;
    expect(block).toMatchObject({ total: 24, rowCount: 7 });
    const [group] = block.entries as readonly SentGroup[];
    expect(group).toBeInstanceOf(SentGroup);
    expect(group).toMatchObject({ steps: WARD_A, count: 4, label: 'Ward A' });
    expect(group.totals).toEqual({
      [idOf([], 0)]: 19,
      [idOf([], 1)]: 90,
      [idOf(['2025'], 0)]: 9,
      [idOf(['2025'], 1)]: 90,
      [idOf(['2025', 'Q2'], 0)]: 9,
      [idOf(['2025', 'Q2'], 1)]: 90,
    });
  });

  it('leave out a cell under no column, and warn of it once', async () => {
    const warn = warnings();
    const cells = [{ path: ['2027'], totals: [1, 1] }];
    const groups = { groups: [{ key: 2, count: 1, totals: [1, 1], cells }] };
    const { blocks, answers, read } = setUp(byColumn(ALL_ROWS, groups));
    await read({ columns: 'ask' });
    answers.place(VIEW, blocks[0].columns);
    await read({ group: WARD_A });
    const [group] = blocks[1].entries as readonly SentGroup[];
    expect(Object.keys(group.totals)).toEqual([idOf([], 0), idOf([], 1)]);
    expect(group.steps.at(-1)).toEqual({ columnId: 'role', key: '2' });
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`["2027"]`'));
  });

  it('warn when none has cells though there are columns', async () => {
    const warn = warnings();
    const groups = { groups: [{ key: 'A', count: 1, totals: [1, 1] }] };
    await setUp(byColumn(ALL_ROWS, groups)).read({ columns: 'ask' });
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`cells`'));
  });

  it('may have only blank cells, which are left out', async () => {
    const warn = warnings();
    const groups = { groups: [{ key: 'A', count: 1, totals: [1, 1], cells: [] }] };
    await setUp(byColumn(ALL_ROWS, groups)).read({ columns: 'ask' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('are read without their cells, and without warnings, when there are too many', async () => {
    const warn = warnings();
    const { blocks, read } = setUp();
    await read({ view: { pivot: { ...PIVOT, maxPaths: 4 } }, columns: 'ask' });
    const [group] = blocks[0].entries as readonly SentGroup[];
    expect(group.totals).toEqual({ [idOf([], 0)]: 19, [idOf([], 1)]: 90 });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('PivotReader: the columns of a run', () => {
  it('count for its next block, before they are shown', async () => {
    const { requests, blocks, answers, read } = setUp();
    await read({ view: { pivot: { ...PIVOT, maxPaths: 4 } }, columns: 'ask' });
    answers.place(VIEW, blocks[0].columns);
    await read({ columns: 'ask' });
    requests.length = 0;
    await read({ columns: blocks[1].columns });
    expect(requests.map(({ columnId }) => columnId)).toEqual(['ward']);
    const [group] = blocks[2].entries as readonly SentGroup[];
    expect(group.totals).toHaveProperty([idOf(['2025'], 0)], 9);
    expect(blocks[2].columns).toBe(blocks[1].columns);
  });
});

describe('PivotReader: failures', () => {
  const [all] = ALL_ROWS.groups;

  it.each([
    ['no groups', {}, '`groups`'],
    ['two groups of all the rows', { groups: [all, all] }, 'one group'],
    ['rows and no cells', { groups: [{ ...all, cells: undefined }] }, '`pathCount`'],
    ['rows and an empty list of cells', { groups: [{ ...all, cells: [] }] }, '`pathCount`'],
    ['too few paths to leave them out', { groups: [{ ...all, cells: null }], pathCount: 3 }, '3'],
    ['all the rows with no count', { groups: [{ ...all, count: undefined }] }, '`count`'],
    ['totals by column', { groups: [{ ...all, totals: { hours: 27 } }] }, '`totals`'],
    ['cells by path', { groups: [{ ...all, cells: { 2025: 17 } }] }, '`cells`'],
    ['a cell without a path', { groups: [{ ...all, cells: [{ totals: [1, 1] }] }] }, '`path`'],
    ['a path that is a text', { groups: [{ ...all, cells: [{ path: '2025' }] }] }, '`path`'],
  ])('says so for %s', async (_, answer, text) => {
    const { blocks, errors, read } = setUp(byColumn(answer as unknown as WjGridPivotPage));
    await read({ columns: 'ask' });
    expect(blocks).toEqual([]);
    expect(errors).toEqual([expect.objectContaining({ message: expect.stringContaining(text) })]);
  });

  it('says so for the totals of a group that are not a list', async () => {
    const groups = { groups: [{ key: 'A', count: 1, totals: { hours: 1 } }] };
    const { blocks, errors, read } = setUp(
      byColumn(ALL_ROWS, groups as unknown as WjGridPivotPage),
    );
    await read({ columns: 'ask' });
    expect(blocks).toEqual([]);
    expect(errors).toEqual([
      expect.objectContaining({ message: expect.stringContaining('`totals`') }),
    ]);
  });

  it('gives up the groups when the columns fail, and says so once', async () => {
    const { errors, aborted, read } = setUp(({ columnId }) =>
      columnId === null ? Promise.reject(new Error('down')) : new Promise(() => undefined),
    );
    await read({ columns: 'ask' });
    expect(errors).toEqual([new Error('down')]);
    expect(aborted).toEqual(['ward']);
  });

  it('gives up the columns when the groups fail', async () => {
    const { errors, aborted, read } = setUp(({ columnId }) =>
      columnId === null ? new Promise(() => undefined) : Promise.reject(new Error('down')),
    );
    await read({ columns: 'ask' });
    expect(errors).toEqual([new Error('down')]);
    expect(aborted).toEqual([null]);
  });

  it('asks no groups when the columns fail at once', async () => {
    const { requests, errors, read } = setUp(() => {
      throw new Error('no server');
    });
    await read({ columns: 'ask' });
    expect(requests).toHaveLength(1);
    expect(errors).toEqual([new Error('no server')]);
  });

  it('gives up both, and hands on nothing any more', async () => {
    const { blocks, errors, aborted, read } = setUp(() => new Promise(() => undefined));
    const giveUp = await read({ columns: 'ask' });
    giveUp();
    expect(aborted).toEqual([null, 'ward']);
    expect([blocks, errors]).toEqual([[], []]);
  });

  it('fails when the block cannot be taken in', async () => {
    const answers = new PivotAnswers();
    const reader = new PivotReader<unknown, unknown>(
      {
        load: () => Promise.resolve({ rows: [] }),
        loadGroups: () => Promise.resolve({ groups: [] }),
        loadPivot: (request) => byColumn()(request) as Promise<WjGridPivotPage>,
      },
      answers,
    );
    const error = vi.fn();
    const next = (): never => {
      throw new Error('no id');
    };
    reader.read({ view: VIEW, content: null, page: 0, size: 10, columns: 'ask' }, { next, error });
    await vi.waitFor(() => expect(error).toHaveBeenCalledExactlyOnceWith(new Error('no id')));
  });
});
