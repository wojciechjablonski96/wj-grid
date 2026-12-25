import { EnvironmentInjector, createEnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RemotePort, RemoteView } from '../contracts/remote-port';
import type { WjGridRemoteRows, WjGridRowsPage, WjGridRowsRequest } from '../model/wj-grid-remote';
import { remotePortOf } from '../services/remote-ports';
import { wjGridRemoteRows } from './wj-grid-remote-rows';

const VIEW: RemoteView = {
  page: 0,
  size: 2,
  sort: [],
  filters: {},
  quickFilter: '',
  params: undefined,
};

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
    expect(calls[0].request).toEqual(VIEW);
    await calls[0].answer({ rows: ['a', 'b'], total: 5 });
    expect(remote.rows()).toEqual(['a', 'b']);
    expect(remote.total()).toBe(5);
    expect(remote.status()).toBe('ready');
    port.show({ ...VIEW });
    expect(calls).toHaveLength(1);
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
    expect(remote.failure()).toBe('offline');
    expect(remote.rows()).toEqual([]);
    expect(remote.total()).toBe(5);
    port.show({ ...VIEW, page: 1 });
    expect(calls).toHaveLength(2);

    remote.retry();
    expect(remote.status()).toBe('loading');
    expect(calls[2].request.page).toBe(1);
    await calls[2].answer({ rows: ['c'], total: 5 });
    expect(remote.failure()).toBeUndefined();
    remote.retry();
    expect(calls).toHaveLength(3);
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
    expect(calls[2].request.page).toBe(1);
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
    expect(remote.failure()).toBeInstanceOf(TypeError);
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
    const disconnect = port.connect()!;
    expect(port.connect()).toBeNull();
    port.show(VIEW);
    disconnect();
    expect(calls[0].abortSignal.aborted).toBe(true);
    expect(port.connect()).not.toBeNull();
    port.show(VIEW);
    expect(calls).toHaveLength(2);
  });

  it('keeps no page for the next grid', async () => {
    const disconnect = port.connect()!;
    port.show(VIEW);
    await calls[0].answer({ rows: ['a'], total: 5 });
    disconnect();
    port.connect();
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
