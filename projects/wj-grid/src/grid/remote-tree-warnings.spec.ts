import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, wjGridRemoteRows } from '@wojciechjablonski/grid-angular';

import { settle, useGrid } from './testing/grid-dom';
import type { TreeServerHost } from './testing/tree-server';
import { showTree, shownRows } from './testing/tree-server';

/* What the console says of a tree of a server that is not set up well (#885, D3). */

const TOP = ['Docs', 'Media', 'Nothing', 'readme'];

/** A tree of rows that are read as a list. */
@Component({
  imports: [WjGrid],
  template: `<wj-grid
    ariaLabel="Files"
    [columns]="[]"
    [parentId]="parentId"
    [remote]="remote"
    [rowId]="rowId"
    [rows]="remote.rows"
  />`,
})
class ListHost {
  readonly remote = wjGridRemoteRows<{ id: string }>({
    load: () => Promise.resolve({ rows: [{ id: 'Docs' }] }),
  });
  readonly rowId = (row: { id: string }) => row.id;
  readonly parentId = () => null;
}

const warningsWith = (configure: (host: TreeServerHost) => void): Promise<string> =>
  warningsWhile(() => showTree(configure));

/** What the grid warned of. */
async function warningsWhile(show: () => Promise<unknown>): Promise<string> {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await show();
  const texts = warn.mock.calls.map(([text]) => String(text));
  warn.mockRestore();
  return texts.join('\n');
}

it('says nothing of a tree that is set up well', async () => {
  expect(await warningsWith(() => undefined)).toBe('');
});

it('says that only the top rows are shown without "parentId"', async () => {
  const text = await warningsWith((host) => host.folderOf.set(undefined));
  expect(text).toContain('wjGridRemoteTree needs "rowId" and "parentId"');
  expect(shownRows()).toEqual(TOP);
});

it('says that "lazyChildren" does nothing', async () => {
  const load = vi.fn();
  const text = await warningsWith((host) => host.lazyChildren.set({ hasMore: () => true, load }));
  expect(text).toContain('"lazyChildren" does nothing with "remote"; use the "childCount"');
  expect(load).not.toHaveBeenCalled();
});

it('says that "groupBy" does nothing, and asks for no function that a tree has not', async () => {
  const text = await warningsWith((host) => host.groupBy.set(['name']));
  expect(text).toContain('"groupBy" does nothing with "parentId"');
  expect(text).not.toContain('loadGroups');
  expect(shownRows()).toEqual(TOP);
});

it('names the function that reads a tree when "parentId" is used with the rows of a list', async () => {
  const text = await warningsWhile(() => {
    useGrid(TestBed.createComponent(ListHost));
    return settle();
  });
  expect(text).toContain('"parentId" does nothing with wjGridRemoteRows');
  expect(text).toContain('with wjGridRemoteTree.');
});
