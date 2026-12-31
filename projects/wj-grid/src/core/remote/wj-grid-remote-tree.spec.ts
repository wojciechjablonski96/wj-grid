import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { RemoteOwner, RemotePort, RemoteView } from '../contracts/remote-port';
import type { WjGridFilters } from '../model/wj-grid-filter';
import type { WjGridTreePage, WjGridTreeRequest } from '../model/wj-grid-remote-tree';
import { remotePortOf } from '../services/remote-ports';
import { wjGridRemoteTree } from './wj-grid-remote-tree';

/* The rows of a tree that a server sends parent by parent (#885, D1, D2, D4 to D6, D9). */

interface Item {
  readonly id: number;
  readonly parentId: number | null | undefined;
  readonly childCount: number | boolean;
}

const SIZE = 2;

const VIEW: RemoteView = {
  page: 0,
  size: SIZE,
  sort: [],
  filters: {},
  combinedFilter: null,
  quickFilter: '',
  params: undefined,
  groupBy: [],
  aggregates: {},
  pivot: null,
  isList: true,
};

const PAGED: RemoteView = { ...VIEW, isList: false };
const SORTED: RemoteView = { ...VIEW, sort: [{ columnId: 'id', direction: 'desc' }] };

/** A row that says it has some below it, unless told. */
const item = (
  id: number,
  parentId: Item['parentId'] = null,
  childCount: Item['childCount'] = true,
): Item => ({ id, parentId, childCount });

/** One call of `load`, which the test answers when it likes. */
interface Call {
  readonly request: WjGridTreeRequest<unknown>;
  readonly abortSignal: AbortSignal;
  answer(rows: readonly Item[], page?: Partial<WjGridTreePage<Item>>): void;
  fail(failure: unknown): void;
}

let calls: Call[];
let came: unknown[][];
let read: unknown[];
let failed: unknown[];
let warnings: string[];
let answerNow: ((request: WjGridTreeRequest<unknown>) => readonly Item[]) | null;
let injector: EnvironmentInjector;
let remote: WjGridRemoteRows<Item>;
let port: RemotePort;

const OWNER: RemoteOwner = {
  rowKey: (row) => (row as Item).id,
  parentOf: (row) => (row as Item).parentId,
  pathOf: () => '[]',
  rowsCame: (keys) => came.push([...keys]),
  contentRead: (key) => read.push(key),
  contentFailed: (key, reason) => failed.push([key, reason]),
};

/** Answers when the test says so, without a wait; at once when `answerNow` knows the rows. */
const load = (request: WjGridTreeRequest<unknown>, abortSignal: AbortSignal) => ({
  subscribe: (observer: {
    next: (page: WjGridTreePage<Item>) => void;
    error: (failure: unknown) => void;
  }) => {
    calls.push({
      request,
      abortSignal,
      answer: (rows, page) => observer.next({ rows, ...page }),
      fail: (failure) => observer.error(failure),
    });
    if (answerNow) {
      answer(answerNow(request));
    }
    return { unsubscribe: () => undefined };
  },
});

beforeEach(() => {
  calls = [];
  answerNow = null;
  came = [];
  read = [];
  failed = [];
  warnings = [];
  vi.spyOn(console, 'warn').mockImplementation((text: string) => warnings.push(text));
  injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  remote = injector.runInContext(() =>
    wjGridRemoteTree<Item>({
      load,
      pageSize: SIZE,
      childCount: ({ childCount }) => childCount,
      matches: ({ id }) => id !== 1,
    }),
  );
  port = remotePortOf(remote)!;
  port.connect(OWNER);
});

afterEach(() => vi.restoreAllMocks());

/** Answers the last call. */
const answer = (rows: readonly Item[], page?: Partial<WjGridTreePage<Item>>): void =>
  calls.at(-1)!.answer(rows, page);

/** Asks for the next block under a row, and answers it. */
function open(key: number, rows: readonly Item[], page?: Partial<WjGridTreePage<Item>>): void {
  port.ask(key);
  answer(rows, page);
}

/** The top rows, all of them. */
function showTop(...rows: readonly Item[]): void {
  port.show(VIEW);
  answer(rows, { total: rows.length });
}

/** Each row with the one it is under: `1 2<1`. */
function outline(): string {
  const { parents } = port.tree()!.links;
  return remote
    .rows()
    .map(({ id }) => (parents.get(id) === null ? `${id}` : `${id}<${parents.get(id)}`))
    .join(' ');
}

const contentOf = (key: number) => port.tree()!.contentOf(key);
const askedFor = (): readonly unknown[] =>
  calls.map(({ request }) => `${request.parentId}:${request.pageIndex}`);

/** Puts rows in the place of those with their ids, and after them the new ones. */
const put =
  (...changed: readonly Item[]) =>
  (rows: readonly Item[]): readonly Item[] => {
    const byId = new Map(changed.map((row) => [row.id, row]));
    const isHere = new Set(rows.map(({ id }) => id));
    return [
      ...rows.map((row) => byId.get(row.id) ?? row),
      ...changed.filter(({ id }) => !isHere.has(id)),
    ];
  };

const without =
  (...ids: readonly number[]) =>
  (rows: readonly Item[]): readonly Item[] =>
    rows.filter(({ id }) => !ids.includes(id));

describe('wjGridRemoteTree: questions', () => {
  it('asks for the top rows with `parentId: null`, and for the rows of a row with its id', () => {
    port.show(VIEW);
    const { sort, filters, combinedFilter, quickFilter, params } = VIEW;
    const question = { sort, filters, combinedFilter, quickFilter, params };
    expect(calls[0].request).toEqual({
      pageIndex: 0,
      pageSize: SIZE,
      ...question,
      parentId: null,
    });
    answer([item(1)]);
    port.ask(1);
    expect(calls[1].request).toEqual({ ...calls[0].request, parentId: 1 });
    expect(port.pending().get(1)).toBe('loading');
    answer([item(2, 1)]);
    expect(outline()).toBe('1 2<1');
    expect(read).toEqual([1]);
    expect(port.pending().size).toBe(0);
  });

  it('is in no tree until the first answer, and has no groups', () => {
    port.show(VIEW);
    expect(port.tree()).toBeNull();
    expect(port.canGroup).toBe(false);
    answer([item(1)]);
    expect(port.tree()).not.toBeNull();
    expect(port.groups()).toBeNull();
  });

  it('takes the number of rows from `rowCount` of the top only', () => {
    port.show(VIEW);
    answer([item(1), item(2)], { total: 2, rowCount: 9 });
    expect(remote.total()).toBe(9);
    expect(port.count()).toMatchObject({ total: 2, rowCount: 9 });
    open(1, [item(3, 1)], { total: 1, rowCount: 1 });
    expect(remote.total()).toBe(9);
    remote.reload();
    answer([item(1), item(2)], { total: 2 });
    expect(remote.total()).toBeUndefined();
  });

  it('fails on an answer without `rows`', () => {
    port.show(VIEW);
    calls[0].answer(undefined as unknown as Item[]);
    expect(remote.status()).toBe('error');
    expect(remote.error()).toBeInstanceOf(TypeError);
  });

  it('gives what the app says of a row', () => {
    showTop(item(1), item(2, null, 3));
    const tree = port.tree()!;
    expect(remote.rows().map((row) => tree.childCount(row))).toEqual([true, 3]);
    expect(remote.rows().map((row) => tree.matches(row))).toEqual([false, true]);
  });

  it('drops every content when a new question is answered, not before', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1)]);
    port.show(SORTED);
    expect(outline()).toBe('1 3<1 2');
    port.ask(2);
    expect(askedFor()).toEqual(['null:0', '1:0', 'null:0']);
    answer([item(2), item(1)], { total: 2 });
    expect(outline()).toBe('2 1');
    expect(contentOf(1)).toMatchObject({ loaded: 0, hasEnded: false });
    expect(port.tree()!.parentOf(3)).toBe(1);
  });

  it('gives up what is under way for a row and below it', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1)]);
    port.ask(3);
    port.ask(2);
    port.giveUp(1);
    expect(calls.map(({ abortSignal }) => abortSignal.aborted).slice(2)).toEqual([true, false]);
    expect(port.pending().has(3)).toBe(false);
  });

  it('tells of a failure, and asks again', () => {
    showTop(item(1));
    port.ask(1);
    calls[1].fail('down');
    expect(failed).toEqual([[1, 'down']]);
    expect(port.pending().get(1)).toBe('failed');
    open(1, [item(2, 1)]);
    expect(outline()).toBe('1 2<1');
  });
});

describe('wjGridRemoteTree: a function of the app that throws', () => {
  it('leaves no rows of the question before', () => {
    port.show(PAGED);
    answer([item(1), item(2)], { total: 2 });
    port.show({ ...SORTED, isList: false });
    const broken = Object.defineProperty(item(3), 'id', {
      get: () => {
        throw new Error('no id');
      },
    });
    answer([broken], { total: 1 });
    expect(remote.status()).toBe('error');
    expect(remote.rows()).toEqual([]);
  });
});

describe('wjGridRemoteTree: what is under a row', () => {
  it('goes on until a block that is not full, or `total`', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1), item(4, 1)]);
    expect(contentOf(1)).toEqual({
      loaded: 2,
      blocks: 1,
      hasEnded: false,
      isOld: false,
      total: undefined,
    });
    open(1, [item(5, 1)]);
    open(2, [item(6, 2), item(7, 2)], { total: 2 });
    expect(askedFor()).toEqual(['null:0', '1:0', '1:1', '2:0']);
    expect(outline()).toBe('1 3<1 4<1 5<1 2 6<2 7<2');
    expect(contentOf(1)!.hasEnded).toBe(true);
    port.ask(2);
    expect(calls).toHaveLength(4);
  });

  it.each([0, false])('never asks for a row whose count is `%s`', (childCount) => {
    showTop(item(1, null, childCount));
    port.ask(1);
    port.ask(99);
    expect(calls).toHaveLength(1);
    expect(contentOf(1)).toMatchObject({ loaded: 0, hasEnded: true });
    expect(contentOf(99)).toBeNull();
  });

  it('asks again for an empty content only when its row is another object', () => {
    showTop(item(1, null, 5), item(2));
    open(1, []);
    expect(contentOf(1)).toMatchObject({ loaded: 0, hasEnded: true });
    remote.update(put(item(2, null, 0)));
    port.ask(1);
    expect(calls).toHaveLength(2);
    remote.update(put(item(1, null, 5)));
    expect(contentOf(1)!.hasEnded).toBe(false);
    open(1, [item(3, 1)]);
    expect(outline()).toBe('1 3<1 2');
  });

  it('leaves out the rows of another parent, with one warning', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1), item(2)]);
    expect(outline()).toBe('1 3<1 2');
    expect(contentOf(1)!.hasEnded).toBe(false);
    // A server that ignores `parentId` would go on for ever.
    open(1, [item(8), item(9)]);
    expect(outline()).toBe('1 3<1 2');
    expect(contentOf(1)!.hasEnded).toBe(true);
    expect(warnings).toEqual([expect.stringContaining('`parentId`')]);
  });

  it('takes the latest answer when a row comes under another parent, with all below it', () => {
    showTop(item(1), item(2), item(3));
    open(1, [item(4, 1), item(5, 1)]);
    open(4, [item(6, 4)]);
    came = [];
    open(2, [item(4, 2)]);
    expect(outline()).toBe('1 5<1 2 4<2 6<4 3');
    expect(came).toEqual([[4]]);
    // One left the block that was read: the next one begins where it was.
    port.ask(1);
    expect(askedFor().at(-1)).toBe('1:0');
  });

  it('takes a row out of the top when it comes under another', () => {
    showTop(item(1), item(2), item(3));
    open(1, [item(3, 1)]);
    expect(outline()).toBe('1 3<1 2');
    remote.reload();
    expect(calls.at(-1)!.request).toMatchObject({ parentId: null, pageIndex: 0 });
  });

  it('reads the next top rows again when one of those before leaves them', () => {
    port.show(VIEW);
    answer([item(1), item(2)]);
    port.show({ ...VIEW, page: 1 });
    const next = calls.at(-1)!;
    port.ask(1);
    answer([item(2, 1)]);
    expect(next.abortSignal.aborted).toBe(true);
    answer([item(1), item(3)]);
    answer([item(4)]);
    expect(outline()).toBe('1 2<1 3 4');
  });

  it('reads them again also from a server that answers at once', () => {
    port.show(VIEW);
    answer([item(1), item(2)]);
    port.show({ ...VIEW, page: 1 });
    port.ask(1);
    answerNow = ({ pageIndex }) => (pageIndex === 0 ? [item(1), item(3)] : [item(4)]);
    calls[2].answer([item(2, 1)]);
    expect(outline()).toBe('1 2<1 3 4');
    expect(remote.status()).toBe('ready');
    expect(read).toEqual([1]);
  });

  it('reads the next rows again when one of those before leaves for another parent', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1), item(4, 1)], { total: 5 });
    port.ask(1);
    const next = calls.at(-1)!;
    open(2, [item(3, 2)]);
    expect(next.abortSignal.aborted).toBe(true);
    // Row 5 moved up into the first block.
    expect(askedFor().slice(-2)).toEqual(['2:0', '1:0']);
    answer([item(4, 1), item(5, 1)], { total: 4 });
    answer([item(6, 1), item(7, 1)], { total: 4 });
    expect(outline()).toBe('1 4<1 5<1 6<1 7<1 2 3<2');
  });

  it('reads the next rows again when one of those before comes at the top', () => {
    port.show(VIEW);
    answer([item(1), item(2)]);
    open(1, [item(3, 1), item(4, 1)]);
    port.ask(1);
    const next = calls.at(-1)!;
    port.show({ ...VIEW, page: 1 });
    answer([item(3)]);
    expect(next.abortSignal.aborted).toBe(true);
    expect(askedFor().at(-1)).toBe('1:0');
  });

  it('asks for nothing more at the top when the answer of a content comes with a top page', () => {
    port.show(VIEW);
    answer([item(1), item(2)]);
    open(1, [item(3, 1), item(4, 1)]);
    port.ask(1);
    port.show({ ...VIEW, page: 1 });
    const top = calls.at(-1)!;
    answerNow = ({ pageIndex }) => (pageIndex === 0 ? [item(4, 1), item(2, 1)] : []);
    top.answer([item(3), item(5)]);
    expect(askedFor().slice(-3)).toEqual(['null:1', '1:0', '1:1']);
    expect(outline()).toBe('1 4<1 2<1 3 5');
    expect(remote.status()).toBe('ready');
  });

  it('takes a row out of the content it had when it comes at the top', () => {
    port.show(VIEW);
    answer([item(1), item(2)]);
    open(1, [item(3, 1)]);
    open(3, [item(4, 3)]);
    port.show({ ...VIEW, page: 1 });
    answer([item(3)]);
    expect(outline()).toBe('1 2 3 4<3');
  });

  it('leaves a row where it is when it comes below itself', () => {
    showTop(item(1));
    open(1, [item(2, 1)]);
    open(2, [item(1, 2), item(3, 2)]);
    expect(outline()).toBe('1 2<1 3<2');
    open(3, [item(3, 3)]);
    expect(outline()).toBe('1 2<1 3<2');
    expect(contentOf(3)!.hasEnded).toBe(true);
  });

  it('shows a part of a larger tree', () => {
    showTop(item(1, 77), item(2, 77));
    expect(outline()).toBe('1 2');
    expect(warnings).toEqual([]);
  });

  it('warns once of filters when the app does not say which rows match', () => {
    const answerTo = (tree: WjGridRemoteRows<Item>, filters: WjGridFilters): void => {
      const shown = remotePortOf(tree)!;
      shown.connect(OWNER);
      shown.show({ ...VIEW, filters });
      answer([item(1)]);
    };
    const withoutMatches = (): WjGridRemoteRows<Item> =>
      injector.runInContext(() => wjGridRemoteTree<Item>({ load, childCount: () => 0 }));
    const filters = { name: { conditions: [{ operator: 'contains', value: 'a' }] } } as const;
    answerTo(remote, filters);
    answerTo(withoutMatches(), {});
    expect(warnings).toEqual([]);
    answerTo(withoutMatches(), filters);
    expect(warnings).toEqual([expect.stringContaining('`matches`')]);
  });

  it('warns of a top row whose parent is there too', () => {
    showTop(item(1), item(2, 1));
    expect(outline()).toBe('1 2');
    expect(warnings).toEqual([expect.stringContaining('top')]);
  });

  it('tells which rows came, once they are there', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1)]);
    expect(came).toEqual([[1, 2], [3]]);
    remote.reload();
    answer([item(1), item(2)]);
    open(1, [item(3, 1), item(4, 1)]);
    expect(came).toEqual([[1, 2], [3], [4]]);
  });

  it('tells of rows that come again for another question', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1)]);
    came = [];
    port.show(SORTED);
    answer([item(2), item(1)]);
    open(1, [item(3, 1)]);
    expect(came).toEqual([[2, 1], [3]]);
  });
});

describe('wjGridRemoteTree: pages', () => {
  const showPage = (page: number): void => port.show({ ...PAGED, page });

  it('keeps what is under the rows of a page that is kept', () => {
    showPage(0);
    answer([item(1), item(2)], { total: 4 });
    open(1, [item(3, 1)]);
    showPage(1);
    answer([item(5), item(6)], { total: 4 });
    expect(outline()).toBe('5 6');
    expect(port.tree()!.contentOf(1)).toBeNull();
    came = [];
    showPage(0);
    expect(calls).toHaveLength(3);
    expect(outline()).toBe('1 3<1 2');
    expect(came).toEqual([]);
  });

  it('takes a row out of a page that is kept', () => {
    showPage(0);
    answer([item(1), item(2)], { total: 4 });
    showPage(1);
    answer([item(5), item(6)], { total: 4 });
    open(5, [item(2, 5)]);
    showPage(0);
    expect(outline()).toBe('1');
  });

  it('drops the pages that are not shown after a change', () => {
    showPage(0);
    answer([item(1), item(2)], { total: 4 });
    open(1, [item(3, 1)]);
    showPage(1);
    answer([item(5), item(6)], { total: 4 });
    remote.update(without(6));
    showPage(0);
    answer([item(1), item(2)], { total: 3 });
    expect(outline()).toBe('1 2');
  });
});

describe('wjGridRemoteTree: update', () => {
  it('gives each parent before the rows below it', () => {
    showTop(item(1), item(2));
    open(2, [item(3, 2)]);
    open(1, [item(4, 1)]);
    open(4, [item(5, 4)]);
    let given: readonly Item[] = [];
    remote.update((rows) => (given = rows));
    expect(given.map(({ id }) => id)).toEqual([1, 4, 5, 2, 3]);
  });

  it('adds rows under a parent, read or not, and at the top', () => {
    showTop(item(1), item(2), item(3, null, 0));
    open(1, [item(4, 1)]);
    came = [];
    remote.update(put(item(5, 1), item(6, 2), item(7, 3), item(8), item(9, 7)));
    expect(outline()).toBe('1 4<1 5<1 2 6<2 3 7<3 9<7 8');
    expect(came).toEqual([[5, 6, 7, 8, 9]]);
    expect(contentOf(2)).toMatchObject({ loaded: 1, hasEnded: false });
    // Nothing is on the server under a row that had none.
    expect(contentOf(3)).toMatchObject({ loaded: 1, hasEnded: true });
    expect(warnings).toEqual([]);
    port.ask(3);
    expect(askedFor()).toEqual(['null:0', '1:0']);
  });

  it('does not show a row whose parent is not here, and says so for a new one', () => {
    showTop(item(1), item(2));
    remote.update(put(item(1, 50)));
    expect(outline()).toBe('2');
    expect(warnings).toEqual([]);
    remote.update(put(item(3, 50)));
    expect(outline()).toBe('2');
    expect(warnings).toEqual([expect.stringContaining('not here')]);
  });

  it('knows the new parent of a row that went where nothing is read', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1)]);
    remote.update(put(item(3, 50)));
    expect(outline()).toBe('1 2');
    expect(port.tree()!.parentOf(3)).toBe(50);
  });

  it('takes the parent that top rows came with as the top, also of a question before', () => {
    showTop(item(1, 77));
    port.show(SORTED);
    answer([], { total: 0 });
    remote.update(put(item(2, 77), item(3, undefined)));
    expect(outline()).toBe('2 3');
  });

  it('takes away a row with all below it, but for those put elsewhere', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1), item(4, 1)]);
    open(3, [item(5, 3)]);
    open(4, [item(6, 4)]);
    remote.update((rows) => without(1)(put(item(4, 2))(rows)));
    expect(outline()).toBe('2 4<2 6<4');
    expect(contentOf(3)).toBeNull();
  });

  it('turns two rows round in one change', () => {
    showTop(item(1));
    open(1, [item(2, 1)]);
    remote.update(put(item(1, 2), item(2, null)));
    expect(outline()).toBe('2 1<2');
    expect(warnings).toEqual([]);
  });

  it('moves nothing when a circle is left, and does not show the new rows in it', () => {
    showTop(item(1), item(2), item(3));
    open(1, [item(4, 1)]);
    remote.update(put(item(1, 4), item(3, 2), item(8, 9), item(9, 8), item(10, 2)));
    expect(outline()).toBe('1 4<1 2 10<2 3');
    expect(warnings).toEqual([expect.stringContaining('circle')]);
  });

  it('follows the totals, and reads the next block from where it is now', () => {
    port.show(VIEW);
    answer([item(1), item(2)], { total: 5, rowCount: 20 });
    open(1, [item(3, 1), item(4, 1)], { total: 6 });
    remote.update((rows) => without(3)(put(item(5, 1), item(6, 1))(rows)));
    expect(contentOf(1)).toMatchObject({ loaded: 3, total: 7 });
    expect(port.count()).toMatchObject({ total: 5, rowCount: 21 });
    remote.update(without(2));
    expect(port.count()).toMatchObject({ total: 4, rowCount: 20 });
    open(1, [item(4, 1), item(7, 1)], { total: 7 });
    answer([item(8, 1)], { total: 7 });
    // The first block again: one of its rows left, so another moved up into it.
    expect(askedFor().slice(-2)).toEqual(['1:0', '1:1']);
    expect(outline()).toBe('1 4<1 5<1 6<1 7<1 8<1');
  });

  it('asks again for what is under way', () => {
    showTop(item(1), item(2));
    port.ask(1);
    port.ask(2);
    remote.update(without(2));
    expect(calls[1].abortSignal.aborted).toBe(true);
    expect(calls[2].abortSignal.aborted).toBe(true);
    expect(askedFor()).toEqual(['null:0', '1:0', '2:0', '1:0']);
  });

  it('changes nothing when it gives the same rows', () => {
    showTop(item(1));
    const tree = port.tree();
    remote.update((rows) => rows);
    expect(port.tree()).toBe(tree);
  });
});

describe('wjGridRemoteTree: reload', () => {
  it('shows old contents until they are read again, at least as many', () => {
    showTop(item(1), item(2));
    open(1, [item(3, 1), item(4, 1)]);
    open(1, [item(5, 1)]);
    remote.reload();
    answer([item(1), item(2)], { total: 2 });
    expect(outline()).toBe('1 3<1 4<1 5<1 2');
    expect(contentOf(1)!.isOld).toBe(true);
    port.ask(1);
    answer([item(3, 1), item(6, 1)]);
    expect(outline()).toBe('1 3<1 4<1 5<1 2');
    answer([item(4, 1)]);
    expect(outline()).toBe('1 3<1 6<1 4<1 2');
    expect(contentOf(1)).toMatchObject({ isOld: false, hasEnded: true });
  });

  it('drops the content of a row that is gone, or that has nothing below it now', () => {
    showTop(item(1), item(2), item(3));
    open(1, [item(4, 1)]);
    open(2, [item(5, 2)]);
    open(3, [item(6, 3)]);
    open(6, [item(7, 6)]);
    remote.reload();
    answer([item(1, null, 0), item(3)], { total: 2 });
    expect(outline()).toBe('1 3 6<3 7<6');
    open(3, [item(6, 3, false)]);
    expect(outline()).toBe('1 3 6<3');
  });

  it('gives up what is asked for a content that goes', () => {
    showTop(item(1));
    open(1, [item(2, 1)]);
    open(2, [item(3, 2)]);
    remote.reload();
    answer([item(1)]);
    port.ask(1);
    const below = calls.length;
    port.ask(2);
    calls[below - 1].answer([item(2, 1, 0)]);
    expect(calls[below].abortSignal.aborted).toBe(true);
    expect(outline()).toBe('1 2<1');
  });

  it('says at the end of old rows that they could not be read again', () => {
    showTop(item(1));
    open(1, [item(2, 1)]);
    remote.reload();
    answer([item(1)]);
    port.ask(1);
    calls.at(-1)!.fail('down');
    expect(contentOf(1)).toMatchObject({ isOld: true, hasEnded: false });
  });
});
