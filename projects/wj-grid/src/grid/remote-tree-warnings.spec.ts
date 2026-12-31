import type { TreeServerHost } from './testing/tree-server';
import { showTree, shownRows } from './testing/tree-server';

/* What the console says of a tree of a server that is not set up well (#885, D3). */

const TOP = ['Docs', 'Media', 'Nothing', 'readme'];

/** What the grid warned of, each text once. */
async function warningsWith(configure: (host: TreeServerHost) => void): Promise<string> {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await showTree(configure);
  const texts = warn.mock.calls.map(([text]) => String(text));
  warn.mockRestore();
  return texts.join('\n');
}

it('says nothing of a tree that is set up well', async () => {
  expect(await warningsWith(() => undefined)).toBe('');
});

it('says that only the top rows are shown without "parentId"', async () => {
  const text = await warningsWith((host) => host.folderOf.set(undefined));
  expect(text).toContain('needs "rowId" and "parentId"');
  expect(shownRows()).toEqual(TOP);
});

it('says that "lazyChildren" does nothing', async () => {
  const load = vi.fn();
  const text = await warningsWith((host) => host.lazyChildren.set({ hasMore: () => true, load }));
  expect(text).toContain('"lazyChildren" does nothing with "remote"');
  expect(load).not.toHaveBeenCalled();
});
