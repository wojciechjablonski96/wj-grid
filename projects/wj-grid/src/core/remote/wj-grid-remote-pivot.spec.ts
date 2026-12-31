import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { PivotQuestion, RemoteOwner, RemotePort, RemoteView } from '../contracts/remote-port';
import type { WjGridPivotPage, WjGridPivotRequest } from '../model/wj-grid-remote-pivot';
import { groupPath } from '../logic/group-rows';
import { pivotColumnId } from '../logic/pivot-ids';
import { remotePortOf } from '../services/remote-ports';
import { wjGridRemotePivot } from './wj-grid-remote-pivot';
import { wjGridRemoteRows } from './wj-grid-remote-rows';

/* The order of questions, answers and failures of a pivot of a server (#889, D10). */

const PIVOT: PivotQuestion = {
  columns: ['year'],
  values: [{ columnId: 'hours', chosen: null, aggregate: 'sum' }],
  sort: null,
  maxPaths: 10,
};

const LIST: RemoteView = {
  page: 0,
  size: 2,
  isList: true,
  sort: [],
  filters: {},
  combinedFilter: null,
  quickFilter: '',
  params: undefined,
  groupBy: ['ward'],
  aggregates: {},
  pivot: PIVOT,
};
const PAGED: RemoteView = { ...LIST, isList: false };
const OFF: RemoteView = { ...LIST, pivot: null };
const FILTERED: RemoteView = { ...LIST, quickFilter: 'a' };

const OWNER: RemoteOwner = {
  rowKey: String,
  parentOf: () => null,
  pathOf: () => '[]',
  rowsCame: () => undefined,
  contentRead: () => undefined,
  contentFailed: () => undefined,
};

/** One call of `loadPivot`, which the test answers when it likes. */
interface Call {
  readonly request: WjGridPivotRequest<unknown>;
  readonly abortSignal: AbortSignal;
  resolve(page: WjGridPivotPage): void;
  reject(failure: unknown): void;
}

let calls: Call[];
let injector: EnvironmentInjector;
let remote: WjGridRemoteRows<string>;
let port: RemotePort;
let disconnect: () => void;

beforeEach(() => {
  calls = [];
  injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  remote = injector.runInContext(() =>
    wjGridRemotePivot<string, unknown>({
      load: () => Promise.resolve({ rows: ['a row'], total: 1 }),
      loadGroups: () => Promise.resolve({ groups: [{ key: 'A', count: 1 }], total: 1 }),
      loadPivot: (request, abortSignal) =>
        new Promise((resolve, reject) => calls.push({ request, abortSignal, resolve, reject })),
    }),
  );
  port = remotePortOf(remote)!;
  disconnect = port.connect(OWNER)!;
});

afterEach(() => vi.restoreAllMocks());

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 8; turn++) {
    await Promise.resolve();
  }
};

/** What waits for an answer: `columns`, or the page of the groups. */
const asked = (): readonly (string | number)[] =>
  calls.map(({ request: { columnId, pageIndex } }) => (columnId === null ? 'columns' : pageIndex));

const ALL_ROWS = (...years: readonly string[]): WjGridPivotPage => ({
  groups: [
    {
      key: null,
      count: 9,
      totals: [27],
      cells: years.map((path) => ({ path: [path], totals: [1] })),
    },
  ],
});

/** Answers all that waits: all the rows with these years, and two groups by page. */
async function answer(years = ['2025'], total: number | null = 6): Promise<void> {
  calls.splice(0).forEach(({ request: { columnId, pageIndex }, resolve }) => {
    const group = (index: number) => ({
      key: `${pageIndex}-${index}`,
      count: 1,
      totals: [1],
      cells: [{ path: [years[0]], totals: [1] }],
    });
    resolve(columnId === null ? ALL_ROWS(...years) : { groups: [group(0), group(1)], total });
  });
  await settle();
}

async function fail(): Promise<void> {
  calls.splice(0).forEach(({ reject }) => reject(new Error('down')));
  await settle();
}

const years = () => port.pivot()?.roots.map(({ valueKey }) => valueKey);
const groups = () => port.groups()?.outermost.groups.map(({ steps }) => steps[0].key);

async function show(view: RemoteView): Promise<void> {
  port.show(view);
  await settle();
}

describe('wjGridRemotePivot', () => {
  it('can pivot, and rows without it cannot', () => {
    expect([port.canPivot, port.canGroup, port.isTree]).toEqual([true, true, false]);
    const load = () => Promise.resolve({ rows: [] });
    const plain = remotePortOf(injector.runInContext(() => wjGridRemoteRows({ load })))!;
    expect([plain.canPivot, plain.pivot()]).toEqual([false, null]);
  });

  it('shows the groups and the columns in one step', async () => {
    port.show(LIST);
    expect(asked()).toEqual(['columns', 0]);
    expect([port.pivot(), port.groups()]).toEqual([null, null]);
    const [columns, block] = calls;
    columns.resolve(ALL_ROWS('2025'));
    await settle();
    expect([port.pivot(), port.groups()]).toEqual([null, null]);
    block.resolve({ groups: [{ key: 'A', count: 9, totals: [27] }], total: 1 });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await settle();
    expect([years(), groups()]).toEqual([['2025'], ['A']]);
    expect(port.groups()?.isPivot).toBe(true);
    expect(port.count()?.rowCount).toBe(9);
    expect(remote.rows()).toEqual([]);
  });

  it('asks only for groups when the sort or the row fields are others', async () => {
    port.show(LIST);
    await answer();
    const sorted: PivotQuestion = { ...PIVOT, sort: { direction: 'desc', by: null } };
    port.show({ ...LIST, pivot: sorted });
    expect(asked()).toEqual([0]);
    expect(port.pivot()?.question).toEqual(PIVOT);
    await answer();
    expect(port.pivot()?.question).toEqual(sorted);
    port.show({ ...LIST, groupBy: ['role'] });
    expect(asked()).toEqual([0]);
    await answer();
    expect(port.pivot()?.groupBy).toEqual(['role']);
    expect(port.count()?.rowCount).toBe(9);
  });

  it('asks nothing when the last row field goes', async () => {
    port.show(LIST);
    await answer();
    port.show({ ...LIST, groupBy: [] });
    expect(calls).toEqual([]);
    expect([port.groups(), port.pivot()?.groupBy, years()]).toEqual([null, [], ['2025']]);
    expect([remote.status(), port.hasMore()]).toEqual(['ready', false]);
    expect(port.count()).toMatchObject({ total: 0, rowCount: 9 });
  });

  it('asks for both in a reload, and shows new columns for the same view', async () => {
    port.show(LIST);
    await answer();
    remote.reload();
    expect(asked()).toEqual(['columns', 0]);
    expect(years()).toEqual(['2025']);
    await answer(['2026']);
    expect(years()).toEqual(['2026']);
  });

  it('asks for both also when the next page comes in the way of a reload', async () => {
    port.show(LIST);
    await answer();
    remote.reload();
    calls.length = 0;
    port.show({ ...LIST, page: 1 });
    expect(asked()).toEqual(['columns', 0]);
    await answer(['2026']);
    // The columns are in this run already.
    expect(asked()).toEqual([1]);
    expect(years()).toEqual(['2025']);
    await answer(['2026']);
    expect([years(), groups()]).toEqual([['2026'], ['0-0', '0-1', '1-0', '1-1']]);
  });

  it('goes back to a question before the other one is answered', async () => {
    port.show(LIST);
    await answer();
    port.show(FILTERED);
    expect(asked()).toEqual(['columns', 0]);
    calls.length = 0;
    port.show(LIST);
    expect(calls).toEqual([]);
    expect([remote.status(), years()]).toEqual(['ready', ['2025']]);
  });

  it('keeps the columns when a page fails, and shows them with the page before', async () => {
    port.show(PAGED);
    await answer();
    port.show({ ...PAGED, page: 1 });
    expect(asked()).toEqual([1]);
    await fail();
    expect([port.pivot(), port.groups()]).toEqual([null, null]);
    port.show(PAGED);
    expect(calls).toEqual([]);
    expect([years(), groups()]).toEqual([['2025'], ['0-0', '0-1']]);
  });

  it('asks again for the columns after a question that failed', async () => {
    port.show(LIST);
    await fail();
    expect(remote.status()).toBe('error');
    remote.retry();
    expect(asked()).toEqual(['columns', 0]);
  });

  it('holds nothing of a page after the last', async () => {
    port.show({ ...PAGED, page: 5 });
    expect(asked()).toEqual(['columns', 5]);
    calls
      .splice(0)
      .forEach(({ request: { columnId }, resolve }) =>
        resolve(columnId === null ? ALL_ROWS('2025') : { groups: [], total: 4 }),
      );
    await settle();
    expect([port.pivot(), port.count()?.total]).toEqual([null, 4]);
    port.show({ ...PAGED, page: 1 });
    expect(asked()).toEqual(['columns', 1]);
  });

  it.each([
    ['a reload', () => remote.reload()],
    ['an update', () => remote.update((rows) => [...rows])],
  ])('asks for the columns again after a time without a pivot and %s', async (_, act) => {
    port.show(LIST);
    await answer();
    await show(OFF);
    expect([port.pivot(), port.groups()?.isPivot]).toEqual([null, false]);
    act();
    await settle();
    port.show(LIST);
    expect(asked()).toEqual(['columns', 0]);
  });

  it('keeps the pivot shown while it waits for the rows without it', async () => {
    port.show(LIST);
    await answer();
    port.show(OFF);
    expect(years()).toEqual(['2025']);
    await settle();
    expect(port.pivot()).toBeNull();
  });

  it('is in its first load again when the grid goes while more groups are read', async () => {
    port.show(LIST);
    await answer();
    port.show({ ...LIST, page: 1 });
    expect(port.isAdding()).toBe(true);
    disconnect();
    expect(port.isAdding()).toBe(false);
    expect(port.hasMore()).toBe(false);
  });

  it('forgets the columns and the groups with the grid', async () => {
    port.show(LIST);
    await answer();
    disconnect();
    expect(port.pivot()).toBeNull();
    expect(port.groups()).toBeNull();
    expect(port.status()).toBe('loading');
    port.connect(OWNER);
    port.show(LIST);
    expect(asked()).toEqual(['columns', 0]);
  });
});

describe('wjGridRemotePivot: groups in groups', () => {
  const NESTED: RemoteView = { ...LIST, groupBy: ['ward', 'role'] };
  const OPEN = groupPath([{ columnId: 'ward', key: '0-0' }]);

  /** What the first group in the open one has in a year. */
  const innerCell = (year: string): unknown => {
    const inner = port.groups()?.contents.get(OPEN)?.groups[0];
    const column = pivotColumnId(groupPath([{ columnId: 'year', key: year }]), 'hours', null);
    return inner?.totals?.[column];
  };

  beforeEach(async () => {
    port.show(NESTED);
    await answer();
    port.ask(OPEN);
  });

  it('asks only for the groups in the open one, with the columns shown', async () => {
    expect(calls.map(({ request }) => request.group)).toEqual([[{ columnId: 'ward', key: '0-0' }]]);
    expect(asked()).toEqual([0]);
    await answer();
    expect(innerCell('2025')).toBe(1);
  });

  it('reads an open group again after a reload, with the new columns', async () => {
    await answer();
    remote.reload();
    await answer(['2026']);
    port.ask(OPEN);
    expect(calls.map(({ request }) => request.group.length)).toEqual([1]);
    await answer(['2026']);
    expect(innerCell('2026')).toBe(1);
  });
});

describe('wjGridRemotePivot: failures of what is shown', () => {
  it('keeps the pivot when a reload fails, and asks for both again', async () => {
    port.show(LIST);
    await answer();
    remote.reload();
    await fail();
    expect([remote.status(), years(), groups()]).toEqual(['error', ['2025'], ['0-0', '0-1']]);
    remote.retry();
    expect(asked()).toEqual(['columns', 0]);
    await answer(['2026']);
    expect(years()).toEqual(['2026']);
  });

  it('asks for the columns again when the app changed rows after a failure', async () => {
    port.show(LIST);
    await answer();
    port.show({ ...LIST, groupBy: ['role'] });
    await fail();
    remote.update((rows) => [...rows]);
    port.show(LIST);
    expect(asked()).toEqual(['columns', 0]);
  });
});

describe('wjGridRemotePivot: updates', () => {
  it('change nothing that is shown, and say to reload', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    port.show(LIST);
    await answer();
    const change = vi.fn((rows: readonly string[]) => [...rows, 'another']);
    remote.update(change);
    remote.update(change);
    expect(change).not.toHaveBeenCalled();
    expect([groups(), remote.rows(), port.count()?.total]).toEqual([['0-0', '0-1'], [], 6]);
    expect(calls).toEqual([]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`reload()`'));
  });

  it('ask again while a question is under way', () => {
    port.show(LIST);
    const [first] = calls.splice(0);
    remote.update((rows) => rows);
    expect(first.abortSignal.aborted).toBe(true);
    expect(asked()).toEqual(['columns', 0]);
  });
});
