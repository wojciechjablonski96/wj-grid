import { WJ_GRID_EN, type WjGridFilters } from '@wojciechjablonski/grid-angular';
import { announcement, elapse, fakeDelays, gridElement, press, settle } from './testing/grid-dom';
import {
  ENTRIES,
  type TreeServerHost,
  cellSaying,
  files,
  folder,
  growing,
  rowSaying,
  serve,
  showTree,
  shownRows,
  toggle,
  toggleOf,
  treegrid,
} from './testing/tree-server';

/* What a tree of a server shows for another question, after a reload, and in pages (#885). */

const T = WJ_GRID_EN.texts;
const byName = (value: string): WjGridFilters => ({
  name: { conditions: [{ operator: 'contains', value }] },
});

/** The text of a row that does not pass the filters. */
const context = (name: string): string => `${name}, ${T.rowTreeNoMatch}`;

/** What a row says of its place: which one it is, and of how many. */
const placeOf = (text: string): readonly (string | null)[] =>
  ['aria-posinset', 'aria-setsize'].map((name) => rowSaying(text).getAttribute(name));

describe('remote tree: another question', () => {
  it('asks for the top, then again for what is open', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await settle();
    await serve(host);
    expect(host.asked()).toEqual([null, 2, null, 2]);
    expect(host.calls[3].request.sort).toEqual([{ columnId: 'name', direction: 'desc' }]);
    expect(shownRows()).toContain('Photos');
  });

  it('gives up what was asked for the old one', async () => {
    const { host } = await showTree();
    await toggle('Media');
    const [media] = host.waiting();
    host.sort.set([{ columnId: 'name', direction: 'asc' }]);
    await settle();
    expect(media.abortSignal.aborted).toBe(true);
  });
});

describe('remote tree: filters', () => {
  it('shows what passes with the rows it is under, and opens them', async () => {
    const { host } = await showTree();
    host.filters.set(byName('300'));
    await settle();
    await serve(host);
    expect(shownRows()).toEqual([context('Media'), context('Photos'), 'file 300']);
    expect(rowSaying('Media').classList.contains('context')).toBe(true);
    expect(rowSaying('file 300').classList.contains('context')).toBe(false);
    // What the user had open is as it was.
    expect(host.openRows()).toEqual({});
  });

  it('leaves the rows as they are until the answer comes', async () => {
    const { host } = await showTree();
    host.filters.set(byName('300'));
    await settle();
    expect(rowSaying('Media').classList.contains('context')).toBe(false);
    expect(cellSaying('Media').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes a row for as long as the filter is there', async () => {
    const { host } = await showTree();
    host.filters.set(byName('300'));
    await settle();
    await serve(host);
    await toggle('Media');
    expect(shownRows()).toEqual([context('Media')]);
    host.filters.set({});
    await settle();
    await serve(host);
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing', 'readme']);
  });

  it('asks for the rows of what only leads to others in a grid as tall as its rows', async () => {
    const { host } = await showTree(growing);
    host.filters.set(byName('300'));
    await settle();
    await serve(host);
    expect(shownRows()).toEqual([context('Media'), context('Photos'), 'file 300']);
  });
});

describe('remote tree: a reload', () => {
  it('shows the old rows until the new ones come, and no row for missing ones', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    host.server.set([...ENTRIES, ...files(2, 1, 202)]);
    host.remote.reload();
    await settle();
    await host.waiting()[0].answer();
    expect(shownRows()).toContain('file 201');
    expect(shownRows()).not.toContain(T.moreRowsLoading);
    await serve(host);
    expect(shownRows()).toContain('file 202');
  });

  it('reads a closed row again when it is opened', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    await toggle('Media');
    host.server.set(ENTRIES.filter(({ id }) => id !== 201));
    host.remote.reload();
    await settle();
    await serve(host);
    expect(host.asked()).toEqual([null, 2, null]);
    await toggle('Media');
    await serve(host);
    expect(host.asked()).toEqual([null, 2, null, 2]);
    expect(shownRows()).not.toContain('file 201');
  });

  it('gives focus to the row around one that is gone', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    cellSaying('file 201').focus();
    host.server.set(ENTRIES.filter(({ folder: of }) => of !== 2));
    host.remote.reload();
    await settle();
    await serve(host);
    expect(gridElement().contains(document.activeElement)).toBe(true);
  });
});

describe('remote tree: pages', () => {
  const inPages = (host: TreeServerHost): void => host.paginator.set('pages');

  it('has pages of the rows at the top, whatever is open', async () => {
    const { host } = await showTree(inPages);
    expect(shownRows()).toEqual(['Docs', 'Media']);
    await toggle('Media');
    await serve(host);
    expect(shownRows()).toEqual(['Docs', 'Media', 'Photos', 'file 200', 'file 201']);
    expect(document.querySelector('wj-grid-paginator')!.textContent).toMatch(/1\D+2\D+4/);
  });

  it('counts the places of the rows at the top over all the pages (#988)', async () => {
    const { host } = await showTree(inPages);
    expect([placeOf('Docs'), placeOf('Media')]).toEqual([
      ['1', '4'],
      ['2', '4'],
    ]);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect([placeOf('Nothing'), placeOf('readme')]).toEqual([
      ['3', '4'],
      ['4', '4'],
    ]);
  });

  it('counts the rows under a row by themselves on every page (#988)', async () => {
    const { host } = await showTree((one) => {
      inPages(one);
      one.pageSize.set(1);
      one.pageIndex.set(1);
    });
    await serve(host);
    await toggle('Media');
    await serve(host);
    expect([placeOf('Media'), placeOf('Photos'), placeOf('file 201')]).toEqual([
      ['2', '4'],
      ['1', '3'],
      ['3', '3'],
    ]);
  });

  it('does not say a size smaller than a place, when the server has fewer rows now (#988)', async () => {
    const { host } = await showTree((one) => {
      inPages(one);
      one.pageIndex.set(1);
    });
    await serve(host);
    host.remote.reload();
    await settle();
    await host.waiting()[0].answer({ rows: [], total: 2 });
    expect([placeOf('Nothing'), placeOf('readme')]).toEqual([
      ['3', '-1'],
      ['4', '-1'],
    ]);
  });

  it('does not say how many are at the top when the server did not (#988)', async () => {
    const { host } = await showTree((one) => {
      inPages(one);
      one.hasTotals.set(false);
    });
    await serve(host);
    expect([placeOf('Docs'), placeOf('Media')]).toEqual([
      ['1', '-1'],
      ['2', '-1'],
    ]);
  });

  it('keeps an open row open when the user comes back', async () => {
    const { host } = await showTree(inPages);
    await toggle('Media');
    await serve(host);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect(shownRows()).toEqual(['Nothing', 'readme']);
    host.pageIndex.set(0);
    await settle();
    await serve(host);
    expect(shownRows()).toContain('file 201');
  });

  it('adds rows at the top with the button, and says how many of them there are', async () => {
    const { host } = await showTree((one) => one.paginator.set('loadMore'));
    await toggle('Media');
    await serve(host);
    document.querySelector<HTMLElement>('wj-grid-paginator button')!.click();
    await settle();
    await serve(host);
    expect(shownRows()).toHaveLength(4 + 3);
    expect(document.querySelector('wj-grid-paginator')!.textContent).toContain('4');
  });
});

describe('remote tree: more rows at the top', () => {
  const many = [...Array.from({ length: 25 }, (_, index) => folder(1000 + index, `F${index}`))];

  it('reads them near the end, after what is open and in view', async () => {
    const { host } = await showTree((one) => {
      one.server.set([...many, ...files(1000, 2, 1)]);
      one.height.set('80rem');
    });
    await serve(host);
    expect(host.asked()).toEqual([null, null, null]);
    expect(host.calls.map(({ request }) => request.pageIndex)).toEqual([0, 1, 2]);
    expect(shownRows()).toHaveLength(25);
    expect(rowSaying('F3').getAttribute('aria-setsize')).toBe('25');
  });

  it('does not say how many rows are shown in all while some are to come', async () => {
    await showTree((one) => {
      one.server.set(many);
      one.height.set('10rem');
      one.hasTotals.set(false);
    });
    expect(treegrid().getAttribute('aria-rowcount')).toBe('-1');
    expect(rowSaying('F1').getAttribute('aria-setsize')).toBe('-1');
  });

  it('says in rows how many came to who is at the end with the keyboard', async () => {
    fakeDelays();
    const { host } = await showTree((one) => {
      one.server.set([...many.slice(0, 9), folder(2, 'Last'), ...many.slice(9), ...files(2, 1, 1)]);
      one.height.set('10rem');
    });
    cellSaying('F0').focus();
    await press('{Control>}{End}{/Control}');
    await elapse();
    await serve(host);
    await elapse();
    expect(announcement()).toBe(T.rowsLoaded(20, 26));
  });
});

describe('remote tree: a row that the server says has something in it', () => {
  it('has a button until its content turns out to be empty', async () => {
    const { host } = await showTree((one) => one.hasCounts.set(false));
    expect(toggleOf('Nothing')).not.toBeNull();
    await toggle('Nothing');
    await serve(host);
    expect(toggleOf('Nothing')).toBeNull();
    expect(cellSaying('Nothing').getAttribute('aria-expanded')).toBeNull();
  });
});
