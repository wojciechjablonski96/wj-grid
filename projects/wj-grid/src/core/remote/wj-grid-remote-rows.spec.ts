import { EnvironmentInjector, createEnvironmentInjector, effect, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RemoteOwner, RemotePort, RemoteView } from '../contracts/remote-port';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { WjGridRowsPage, WjGridRowsRequest } from '../model/wj-grid-remote';
import { remotePortOf } from '../services/remote-ports';
import { wjGridRemoteRows } from './wj-grid-remote-rows';

const VIEW: RemoteView = {
  page: 0,
  size: 2,
  sort: [],
  filters: {},
  combinedFilter: null,
  quickFilter: '',
  params: undefined,
  groupBy: [],
  aggregates: {},
  pivot: null,
  isList: false,
};

/** A grid whose rows are their own keys. */
const OWNER: RemoteOwner = {
  rowKey: String,
  parentOf: () => null,
  pathOf: () => '[]',
  rowsCame: () => undefined,
  contentRead: () => undefined,
  contentFailed: () => undefined,
};

const LIST: RemoteView = { ...VIEW, isList: true };
const upTo = (page: number): RemoteView => ({ ...LIST, page });

/** One call of `load`, which the test answers when it likes. */
interface Call {
  readonly request: WjGridRowsRequest<unknown>;
  readonly abortSignal: AbortSignal;
  answer(page: WjGridRowsPage<string>): Promise<void>;
  fail(failure: unknown): Promise<void>;
}

let calls: Call[];
let injector: EnvironmentInjector;
let remote: WjGridRemoteRows<string>;
let port: RemotePort;

const load = (
  request: WjGridRowsRequest<unknown>,
  abortSignal: AbortSignal,
): Promise<WjGridRowsPage<string>> =>
  new Promise((resolve, reject) => {
    calls.push({
      request,
      abortSignal,
      answer: (page) => Promise.resolve(resolve(page)),
      fail: (failure) => Promise.resolve(reject(failure)),
    });
  });

function create(params?: () => unknown): void {
  injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  remote = injector.runInContext(() => wjGridRemoteRows<string, unknown>({ load, params }));
  port = remotePortOf(remote)!;
}

beforeEach(() => {
  calls = [];
  create();
});

describe('wjGridRemoteRows', () => {
  it('asks nothing until a grid shows it, and is loading until then', () => {
    expect(calls).toEqual([]);
    expect(remote.status()).toBe('loading');
    remote.reload();
    expect(calls).toEqual([]);
  });

  it('asks for the view, and has its rows and total once answered', async () => {
    port.show(VIEW);
    const { page, size, sort, filters, combinedFilter, quickFilter, params } = VIEW;
    expect(calls[0].request).toEqual({
      pageIndex: page,
      pageSize: size,
      sort,
      filters,
      combinedFilter,
      quickFilter,
      params,
      group: [],
    });
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
    expect(remote.rows()).toEqual(['a', 'b']);
    expect(remote.total()).toBe(5);
    expect(remote.status()).toBe('ready');
    port.show({ ...VIEW });
    expect(calls).toHaveLength(1);
  });

  it('takes `total: null` as a total that is not known', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    port.show(VIEW);
    await calls[0].answer({ rows: ['a', 'b'], total: null });
    expect(remote.total()).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    port.show({ ...VIEW, isList: true });
    await calls[1].answer({ rows: ['a', 'b'], total: null });
    expect(remote.total()).toBeUndefined();
    expect(port.hasMore()).toBe(true);
  });

  it.each(['5', NaN, -1, 1.5, Infinity])(
    'warns of the total %j, and takes it as not known',
    async (total) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      port.show(VIEW);
      await calls[0].answer({ rows: ['a', 'b'], total: total as number });
      expect(remote.total()).toBeUndefined();
      expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`total`'));
    },
  );

  it('fails when it cannot take an answer in, as with a `rowId` that throws', async () => {
    const failure = new Error('no id');
    const rowKey = (): never => {
      throw failure;
    };
    port.connect({ ...OWNER, rowKey });
    port.show({ ...VIEW, isList: true });
    await calls[0].answer({ rows: ['a', 'b'] });
    expect(remote.status()).toBe('error');
    expect(remote.error()).toBe(failure);
  });

  it('keeps the rows until another view is answered, and drops what comes late', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    port.show({ ...VIEW, page: 2 });
    expect(calls[1].abortSignal.aborted).toBe(true);
    expect(remote.rows()).toEqual(['a']);
    await calls[2].answer({ rows: ['e'], total: 5 });
    await calls[1].answer({ rows: ['c'], total: 5 });
    expect(remote.rows()).toEqual(['e']);
    expect(port.answered()?.page).toBe(2);
  });

  it('goes back to a page it has without a request, until another question or total', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    await calls[1].answer({ rows: ['c'], total: 5 });
    port.show(VIEW);
    expect(remote.rows()).toEqual(['a']);
    expect(calls).toHaveLength(2);

    port.show({ ...VIEW, page: 2 });
    await calls[2].answer({ rows: ['e'], total: 6 });
    port.show(VIEW);
    expect(calls).toHaveLength(4);
    await calls[3].answer({ rows: ['a'], total: 6 });
    port.show({ ...VIEW, quickFilter: 'x' });
    await calls[4].answer({ rows: ['x'], total: 1 });
    port.show(VIEW);
    expect(calls).toHaveLength(6);
  });

  it('gives a kept page while another is under way, and gives that up', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    port.show(VIEW);
    expect(calls[1].abortSignal.aborted).toBe(true);
    expect(remote.status()).toBe('ready');
    expect(remote.rows()).toEqual(['a']);
  });

  it('has no rows of another view after a failure, keeps the total, and asks again', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    await calls[1].fail('offline');
    expect(remote.status()).toBe('error');
    expect(remote.error()).toBe('offline');
    expect(remote.rows()).toEqual([]);
    expect(remote.total()).toBe(5);
    port.show({ ...VIEW, page: 1 });
    expect(calls).toHaveLength(2);

    remote.retry();
    expect(remote.status()).toBe('loading');
    expect(calls[2].request.pageIndex).toBe(1);
    await calls[2].answer({ rows: ['c'], total: 5 });
    expect(remote.error()).toBeUndefined();
    remote.retry();
    expect(calls).toHaveLength(3);
  });

  it('tells an effect of a failure for the same reason as the one before (#749)', async () => {
    port.show(VIEW);
    await calls[0].fail('offline');
    const read = vi.fn(() => remote.error());
    TestBed.runInInjectionContext(() => effect(read));
    TestBed.tick();
    expect(read).toHaveBeenCalledTimes(1);

    remote.retry();
    await calls[1].fail('offline');
    TestBed.tick();
    expect(read).toHaveBeenCalledTimes(2);
    expect(read).toHaveLastReturnedWith('offline');
  });

  it('keeps the rows and the view while it reloads, and when that fails', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    const answered = port.answered();
    remote.reload();
    expect(remote.rows()).toEqual(['a']);
    await calls[1].fail('offline');
    expect(remote.status()).toBe('error');
    expect(remote.rows()).toEqual(['a']);
    remote.retry();
    await calls[2].answer({ rows: ['b'], total: 5 });
    expect(remote.rows()).toEqual(['b']);
    expect(port.answered()).toBe(answered);
  });

  it('waits for the last page when the one asked for is past the end', async () => {
    port.show({ ...VIEW, page: 4 });
    await calls[0].answer({ rows: [], total: 5 });
    expect(remote.status()).toBe('loading');
    expect(remote.total()).toBe(5);
    port.show({ ...VIEW, page: 2 });
    await calls[1].answer({ rows: ['e'], total: 5 });
    expect(remote.rows()).toEqual(['e']);
  });
});

describe('wjGridRemoteRows: changes, params and grids', () => {
  it('changes the rows and the total, and forgets the other pages', async () => {
    port.show({ ...VIEW, page: 1 });
    await calls[0].answer({ rows: ['c', 'd'], total: 5 });
    port.show(VIEW);
    await calls[1].answer({ rows: ['a', 'b'], total: 5 });
    remote.update((rows) => rows);
    remote.update((rows) => rows.slice(1));
    expect(remote.rows()).toEqual(['b']);
    expect(remote.total()).toBe(4);
    expect(calls).toHaveLength(2);
    port.show({ ...VIEW, page: 1 });
    expect(calls).toHaveLength(3);
  });

  it('asks again for what is under way when the rows change', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    remote.update((rows) => rows.slice(1));
    expect(calls[1].abortSignal.aborted).toBe(true);
    expect(calls[2].request.pageIndex).toBe(1);
  });

  it('reads the page again when a change leaves it empty and there are other rows', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
    remote.update(() => []);
    expect(remote.total()).toBe(3);
    expect(calls).toHaveLength(2);
    await calls[1].answer({ rows: ['c'], total: 1 });
    remote.update(() => []);
    expect(remote.total()).toBe(0);
    expect(calls).toHaveLength(2);
  });

  it('forgets the other pages also when the row that changed is on one of them', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, page: 1 });
    await calls[1].answer({ rows: ['c'], total: 5 });
    remote.update((rows) => rows);
    port.show(VIEW);
    expect(calls).toHaveLength(3);
  });

  it('asks again when something changes before the first answer', () => {
    port.show(VIEW);
    remote.update((rows) => [...rows, 'new']);
    expect(calls).toHaveLength(2);
    expect(remote.rows()).toEqual([]);
  });

  it('asks again for a question whose answer it had, once another was asked', async () => {
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    port.show({ ...VIEW, quickFilter: 'x' });
    await calls[1].fail('offline');
    port.show(VIEW);
    expect(calls).toHaveLength(3);
  });

  it('fails on an answer without rows', async () => {
    port.show(VIEW);
    await calls[0].answer(undefined as unknown as WjGridRowsPage<string>);
    expect(remote.status()).toBe('error');
    expect(remote.error()).toBeInstanceOf(TypeError);
  });

  it('gives its params as the same object until they are other data', () => {
    const unit = signal(1);
    create(() => ({ unit: unit(), status: 'ACTIVE' }));
    const params = port.params();
    unit.set(2);
    unit.set(1);
    expect(port.params()).toBe(params);
    unit.set(2);
    expect(port.params()).toEqual({ unit: 2, status: 'ACTIVE' });
  });

  it('serves one grid, and asks again for the next one', async () => {
    const disconnect = port.connect(OWNER)!;
    expect(port.connect(OWNER)).toBeNull();
    port.show(VIEW);
    disconnect();
    expect(calls[0].abortSignal.aborted).toBe(true);
    expect(port.connect(OWNER)).not.toBeNull();
    port.show(VIEW);
    expect(calls).toHaveLength(2);
  });

  it('keeps no page for the next grid', async () => {
    const disconnect = port.connect(OWNER)!;
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    disconnect();
    port.connect(OWNER);
    port.show(VIEW);
    expect(calls).toHaveLength(2);
  });

  it('gives up what is under way when it is destroyed', async () => {
    port.show(VIEW);
    injector.destroy();
    expect(calls[0].abortSignal.aborted).toBe(true);
    await calls[0].answer({ rows: ['a'], total: 1 });
    expect(remote.rows()).toEqual([]);
    remote.reload();
    expect(calls).toHaveLength(1);
  });
});

describe('wjGridRemoteRows: a list', () => {
  beforeEach(() => port.connect(OWNER));

  async function showFirstPage(): Promise<void> {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
  }

  it('adds the next page below, as the same view, until the total is there', async () => {
    await showFirstPage();
    const answered = port.answered();
    expect(port.hasMore()).toBe(true);
    port.show(upTo(1));
    expect(port.isAdding()).toBe(true);
    expect(calls[1].request.pageIndex).toBe(1);
    await calls[1].answer({ rows: ['c', 'd'], total: 5 });
    expect(remote.rows()).toEqual(['a', 'b', 'c', 'd']);
    port.show(upTo(2));
    await calls[2].answer({ rows: ['e'], total: 5 });
    expect(port.hasMore()).toBe(false);
    expect(port.answered()).toBe(answered);
    port.show(upTo(3));
    expect(calls).toHaveLength(3);
    expect(remote.status()).toBe('ready');
  });

  it('ends without a total at a page that is not full, or that has nothing new', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    expect(port.hasMore()).toBe(true);
    port.show(upTo(1));
    await calls[1].answer({ rows: ['a', 'b'] });
    expect(port.hasMore()).toBe(false);
    expect(remote.rows()).toEqual(['a', 'b']);
  });

  it('leaves out a row that comes twice, and goes on', async () => {
    await showFirstPage();
    port.show(upTo(1));
    await calls[1].answer({ rows: ['b', 'c'], total: 6 });
    expect(remote.rows()).toEqual(['a', 'b', 'c']);
    expect(port.hasMore()).toBe(true);
  });

  it('keeps the rows when the next page fails, and asks that page again', async () => {
    await showFirstPage();
    port.show(upTo(1));
    await calls[1].fail('offline');
    expect(remote.status()).toBe('error');
    expect(port.isAdding()).toBe(true);
    expect(remote.rows()).toEqual(['a', 'b']);
    remote.retry();
    expect(calls[2].request.pageIndex).toBe(1);
    await calls[2].answer({ rows: ['c', 'd'], total: 5 });
    expect(remote.rows()).toHaveLength(4);
  });

  it('reads the pages of a reload one by one, and shows them when all are there', async () => {
    await showFirstPage();
    port.show(upTo(1));
    await calls[1].answer({ rows: ['c', 'd'], total: 5 });
    remote.reload();
    expect(port.isAdding()).toBe(false);
    await calls[2].answer({ rows: ['A', 'B'], total: 5 });
    expect(remote.rows()).toEqual(['a', 'b', 'c', 'd']);
    expect(calls[3].request.pageIndex).toBe(1);
    await calls[3].answer({ rows: ['C', 'D'], total: 5 });
    expect(remote.rows()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('starts a reload again, not a page, when the rows change meanwhile', async () => {
    await showFirstPage();
    remote.reload();
    remote.update((rows) => rows.slice(1));
    expect(calls[2].request.pageIndex).toBe(0);
    await calls[2].answer({ rows: ['b', 'c'], total: 4 });
    expect(remote.rows()).toEqual(['b', 'c']);
  });

  it('keeps a reload that is due when more is asked for, also after it failed', async () => {
    await showFirstPage();
    remote.reload();
    port.show(upTo(1));
    expect(calls[2].request.pageIndex).toBe(0);
    await calls[2].fail('offline');
    remote.retry();
    await calls[3].answer({ rows: ['A', 'B'], total: 5 });
    await calls[4].answer({ rows: ['C', 'D'], total: 5 });
    expect(remote.rows()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('asks from the start when pages become a list, and shows a kept page after', async () => {
    port.show({ ...VIEW, page: 1 });
    await calls[0].answer({ rows: ['c', 'd'], total: 5 });
    port.show(LIST);
    await calls[1].answer({ rows: ['a', 'b'], total: 5 });
    expect(port.hasMore()).toBe(true);
    port.show({ ...VIEW, page: 1 });
    // One of the pages kept.
    expect(calls).toHaveLength(2);
    expect(remote.rows()).toEqual(['c', 'd']);
  });

  it('reads all the pages of a saved place, and takes away those after a smaller one', async () => {
    port.show(upTo(1));
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
    expect(remote.rows()).toEqual([]);
    await calls[1].answer({ rows: ['c', 'd'], total: 5 });
    expect(remote.rows()).toHaveLength(4);
    port.show(LIST);
    expect(remote.rows()).toEqual(['a', 'b']);
    expect(port.hasMore()).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it('gives up a page that comes after one answered at once', () => {
    const abortSignals: AbortSignal[] = [];
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    remote = injector.runInContext(() =>
      wjGridRemoteRows<string>({
        load: ({ pageIndex: page }, abortSignal) => {
          abortSignals.push(abortSignal);
          return {
            subscribe: (observer) => {
              if (page === 0) {
                observer.next({ rows: ['a', 'b'], total: 5 });
              }
              return { unsubscribe: () => undefined };
            },
          };
        },
      }),
    );
    remotePortOf(remote)!.show(upTo(1));
    injector.destroy();
    expect(abortSignals.map(({ aborted }) => aborted)).toEqual([false, true]);
  });
});

describe('wjGridRemoteRows: a list goes on after an update (#739)', () => {
  beforeEach(() => port.connect(OWNER));

  const pages = (): number[] => calls.map(({ request }) => request.pageIndex);

  async function showTwoPages(total?: number): Promise<void> {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'], total });
    port.show(upTo(1));
    await calls[1].answer({ rows: ['c', 'd'], total });
  }

  it('past the pages with the rows it added', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    remote.update((rows) => ['x', 'y', ...rows]);
    port.show(upTo(1));
    await calls[1].answer({ rows: ['a', 'b'] });
    expect(remote.status()).toBe('loading');
    await calls[2].answer({ rows: ['c', 'd'] });
    expect(pages()).toEqual([0, 1, 2]);
    expect(remote.rows()).toEqual(['x', 'y', 'a', 'b', 'c', 'd']);
    // Two pages for the grid, three on the server: the next one is still asked for.
    port.show(upTo(2));
    expect(pages()).toEqual([0, 1, 2, 3]);
  });

  it('from the page where the rows moved to when it removed one', async () => {
    await showTwoPages(6);
    remote.update((rows) => rows.slice(1));
    port.show(upTo(2));
    await calls[2].answer({ rows: ['d', 'e'], total: 5 });
    await calls[3].answer({ rows: ['f'], total: 5 });
    expect(pages()).toEqual([0, 1, 1, 2]);
    expect(remote.rows()).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(port.hasMore()).toBe(false);
  });

  it('from the start when it removed them all, without a total', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    remote.update(() => []);
    port.show(upTo(1));
    await calls[1].answer({ rows: ['c', 'd'] });
    await calls[2].answer({ rows: ['e'] });
    expect(pages()).toEqual([0, 0, 1]);
    expect(remote.rows()).toEqual(['c', 'd', 'e']);
  });

  it('counts the rows it removed, also when it added as many', async () => {
    await showTwoPages();
    remote.update((rows) => [...rows.slice(1), 'z']);
    port.show(upTo(2));
    expect(calls[2].request.pageIndex).toBe(1);
  });

  it('asks no page again when it only replaced or added rows', async () => {
    await showTwoPages();
    remote.update((rows) => [...rows, 'z']);
    remote.update((rows) => [...rows]);
    port.show(upTo(2));
    expect(calls[2].request.pageIndex).toBe(2);
  });

  it('from the same page after a failure', async () => {
    await showTwoPages();
    remote.update((rows) => rows.slice(1));
    port.show(upTo(2));
    await calls[2].answer({ rows: ['d', 'e'] });
    await calls[3].fail('offline');
    expect(remote.rows()).toEqual(['b', 'c', 'd']);
    remote.retry();
    expect(calls[4].request.pageIndex).toBe(1);
  });

  it('from the rows left when the list is made shorter', async () => {
    await showTwoPages();
    port.show(LIST);
    remote.update((rows) => rows.slice(1));
    port.show(upTo(1));
    expect(calls[2].request.pageIndex).toBe(0);
  });

  it('from the start when a shorter list has only rows it added', async () => {
    await showTwoPages();
    remote.update((rows) => ['x', 'y', ...rows]);
    port.show(LIST);
    expect(remote.rows()).toEqual(['x', 'y']);
    port.show(upTo(1));
    expect(calls[2].request.pageIndex).toBe(0);
  });

  it('but not for ever when the server sends the same page', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    remote.update((rows) => ['x', 'y', ...rows]);
    port.show(upTo(1));
    await calls[1].answer({ rows: ['a', 'b'] });
    await calls[2].answer({ rows: ['a', 'b'] });
    expect(calls).toHaveLength(3);
    expect(remote.status()).toBe('ready');
    expect(port.hasMore()).toBe(false);
  });

  it('past a page read again that has nothing new, as rows came in on the server', async () => {
    await showTwoPages(6);
    remote.update((rows) => rows.slice(1));
    port.show(upTo(2));
    // The server has N b | c d | e f by now.
    await calls[2].answer({ rows: ['c', 'd'], total: 6 });
    await calls[3].answer({ rows: ['e', 'f'], total: 6 });
    expect(remote.rows()).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(port.hasMore()).toBe(false);
  });

  it('past the rows it added, also when others came in on the server before', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    port.show(upTo(1));
    await calls[1].answer({ rows: ['b', 'c'] });
    remote.update((rows) => ['x', 'y', ...rows]);
    port.show(upTo(2));
    // The server has x y | N a | b c | d e.
    await calls[2].answer({ rows: ['b', 'c'] });
    await calls[3].answer({ rows: ['d', 'e'] });
    expect(remote.rows()).toEqual(['x', 'y', 'a', 'b', 'c', 'd', 'e']);
  });

  it('but not for ever when the server starts again after its last page', async () => {
    const sent = [
      ['a', 'b'],
      ['c', 'd'],
    ];
    port.show(LIST);
    await calls[0].answer({ rows: sent[0] });
    port.show(upTo(1));
    await calls[1].answer({ rows: sent[1] });
    port.show(upTo(2));
    for (let next = 2; next < 10 && calls.length > next; next++) {
      await calls[next].answer({ rows: sent[next % 2] });
    }
    expect(pages()).toEqual([0, 1, 2, 3, 4]);
    expect(remote.status()).toBe('ready');
    expect(port.hasMore()).toBe(false);
  });

  it('and reloads all the rows it shows', async () => {
    port.show(LIST);
    await calls[0].answer({ rows: ['a', 'b'] });
    remote.update((rows) => ['x', 'y', ...rows]);
    port.show(upTo(1));
    await calls[1].answer({ rows: ['a', 'b'] });
    await calls[2].answer({ rows: ['c', 'd'] });
    remote.reload();
    await calls[3].answer({ rows: ['x', 'y'] });
    await calls[4].answer({ rows: ['a', 'b'] });
    await calls[5].answer({ rows: ['c', 'd'] });
    expect(remote.rows()).toEqual(['x', 'y', 'a', 'b', 'c', 'd']);
    expect(calls).toHaveLength(6);
  });
});

describe('wjGridRemoteRows: a list of rows without keys', () => {
  it('goes on from the right page when only a new row has none (#739)', async () => {
    interface Row {
      readonly id?: string;
    }
    const asked: number[] = [];
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const rowsOf = injector.runInContext(() =>
      wjGridRemoteRows<Row>({
        pageSize: 2,
        load: ({ pageIndex: page }) => {
          asked.push(page);
          return Promise.resolve({ rows: [{ id: `${page}a` }, { id: `${page}b` }] });
        },
      }),
    );
    const rowsPort = remotePortOf(rowsOf)!;
    rowsPort.connect({ ...OWNER, rowKey: (row) => (row as Row).id ?? row });
    rowsPort.show(LIST);
    await vi.waitFor(() => expect(rowsOf.status()).toBe('ready'));
    rowsOf.update((rows) => [...rows, {}]);
    rowsOf.update((rows) => rows.slice(1));
    rowsPort.show(upTo(1));
    expect(asked).toEqual([0, 0]);
  });

  it('reads no page again after an update, as its rows would come twice (#739)', async () => {
    interface Row {
      readonly name: string;
    }
    const asked: number[] = [];
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const rowsOf = injector.runInContext(() =>
      wjGridRemoteRows<Row>({
        load: ({ pageIndex: page }) => {
          asked.push(page);
          return Promise.resolve({ rows: [{ name: `${page}a` }, { name: `${page}b` }] });
        },
      }),
    );
    const rowsPort = remotePortOf(rowsOf)!;
    rowsPort.connect({ ...OWNER, rowKey: (row) => row });
    rowsPort.show(upTo(1));
    await vi.waitFor(() => expect(rowsOf.status()).toBe('ready'));
    rowsOf.update(([first, ...others]) => [{ ...first }, ...others]);
    rowsPort.show(upTo(2));
    await vi.waitFor(() => expect(rowsOf.status()).toBe('ready'));
    expect(asked).toEqual([0, 1, 2]);
  });
});
