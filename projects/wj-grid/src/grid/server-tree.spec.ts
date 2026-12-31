import { signal } from '@angular/core';
import type { RemoteTree, RemoteView, TreeContent } from '../core/contracts/remote-port';
import { type RowTree, rowTree, treeLinks } from '../core/logic/row-tree';
import { ServerTree } from './server-tree';

/* What a server says of the rows under the others, and what is missing of them (#885). */

interface File {
  readonly id: number;
  readonly parentId: number | null;
  readonly count?: number | boolean;
}

const NOTHING: TreeContent = {
  loaded: 0,
  blocks: 0,
  hasEnded: false,
  isOld: false,
  total: undefined,
};

/** Row 1 has two rows here, row 2 none; `contents` says what was read of them. */
function serverTree(
  contents: Readonly<Record<number, Partial<TreeContent>>>,
  { count = 5 as number | boolean, total = undefined as number | undefined, hasMore = false } = {},
) {
  const rows: readonly File[] = [
    { id: 1, parentId: null, count },
    { id: 2, parentId: null, count },
    { id: 11, parentId: 1, count: 0 },
    { id: 12, parentId: 1, count: 0 },
  ];
  const links = treeLinks(
    rows,
    ({ id }) => id,
    ({ parentId }) => parentId,
  );
  const tree: RowTree<File> = rowTree(rows, ({ id }) => id, links);
  const sent: RemoteTree = {
    links,
    childCount: (row) => (row as File).count ?? 0,
    matches: () => true,
    contentOf: (key) => {
      const content = contents[key as number];
      return content ? { ...NOTHING, ...content } : null;
    },
    parentOf: (key) => links.parents.get(key),
  };
  const server = new ServerTree<File>({
    remote: signal({
      tree: signal(sent),
      count: signal({ view: {} as RemoteView, total, rowCount: undefined }),
      hasMore: signal(hasMore),
    }),
    topRows: () => tree.roots,
    topCountOf: (loaded) => total ?? loaded,
  });
  const nodeOf = (id: number) => tree.byKey.get(id)!;
  return { server, nodeOf };
}

describe('ServerTree: what is missing under a row', () => {
  it('is something until the content ended', () => {
    const { server, nodeOf } = serverTree({ 1: { blocks: 1 }, 2: { hasEnded: true, blocks: 1 } });
    expect(server.gapOf(nodeOf(1))?.parent).toBe(nodeOf(1));
    expect(server.gapOf(nodeOf(2))).toBeNull();
  });

  it('has a key that stays, and another one after each block', () => {
    const { server, nodeOf } = serverTree({ 1: { blocks: 1 } });
    const next = serverTree({ 1: { blocks: 2 } });
    const key = server.gapOf(nodeOf(1))!.key;
    expect(server.gapOf(nodeOf(1))!.key).toBe(key);
    expect(next.server.gapOf(next.nodeOf(1))!.key.path).not.toBe(key.path);
  });

  it('is something when the app took all the old rows out, for they are read again', () => {
    const old = { hasEnded: true, isOld: true, blocks: 1 };
    const { server, nodeOf } = serverTree({ 1: old, 2: old });
    expect(server.gapOf(nodeOf(1))).toBeNull();
    expect(server.gapOf(nodeOf(2))).not.toBeNull();
  });

  it('knows of which row a key stood for missing ones', () => {
    const { server, nodeOf } = serverTree({ 1: { blocks: 1 } });
    expect(server.parentOfGap(server.gapOf(nodeOf(1))!.key)).toBe(1);
    expect(server.parentOfGap(1)).toBeUndefined();
  });
});

describe('ServerTree: whether a content is read', () => {
  it.each([
    ['nothing came', {}, false],
    ['a block came', { blocks: 1 }, true],
    ['it ended without a block', { hasEnded: true }, true],
    ['it is old', { blocks: 1, isOld: true }, false],
  ])('%s', (_, content, isRead) => {
    const { server, nodeOf } = serverTree({ 1: content });
    expect(server.isRead(nodeOf(1))).toBe(isRead);
  });
});

describe('ServerTree: how many rows are under one', () => {
  it.each([
    ['those here, once it ended', { hasEnded: true, total: 9 }, 5, 2],
    ['the total of the answers', { total: 9 }, 5, 9],
    ['else what the app says', {}, 5, 5],
    ['nobody knows when the app only says that there are some', {}, true, null],
    ['nor when the rows here have reached the number', { total: 2 }, 5, null],
    ['the larger number while they are old', { hasEnded: true, isOld: true }, 5, 5],
  ])('%s', (_, content, count, size) => {
    const { server, nodeOf } = serverTree({ 1: content }, { count });
    expect(server.sizeOf(nodeOf(1))).toBe(size);
  });

  it('nobody knows when the old rows are gone and the app only says that there are some', () => {
    const old = { hasEnded: true, isOld: true, blocks: 1 };
    const { server, nodeOf } = serverTree({ 2: old }, { count: true });
    expect(server.sizeOf(nodeOf(2))).toBeNull();
  });

  it.each([
    ['those here', undefined, false, 2],
    ['the total', 7, true, 7],
    ['nobody knows when more are to come without a total', undefined, true, null],
  ])('at the top: %s', (_, total, hasMore, size) => {
    const { server } = serverTree({}, { total, hasMore });
    expect(server.sizeOf(null)).toBe(size);
  });
});
