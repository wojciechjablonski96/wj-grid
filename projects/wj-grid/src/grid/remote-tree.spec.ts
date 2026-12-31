import { active, announcement, elapse, fakeDelays, press, settle } from './testing/grid-dom';
import {
  BLOCK,
  ENTRIES,
  askTree,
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

/* A tree whose rows a server gives (#885), on a real grid: what is asked, and when. */

const names = (from: number, count: number): readonly string[] =>
  files(null, count, from).map(({ name }) => name);

describe('remote tree: opening rows', () => {
  it('asks for the rows at the top, and shows which can be opened', async () => {
    const { host } = await askTree();
    expect(host.asked()).toEqual([null]);
    await host.waiting()[0].answer();
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing', 'readme']);
    expect(toggleOf('Docs')).not.toBeNull();
    expect(cellSaying('Docs').getAttribute('aria-expanded')).toBe('false');
    // The server says that there is nothing in it.
    expect(toggleOf('Nothing')).toBeNull();
    expect(cellSaying('readme').getAttribute('aria-expanded')).toBeNull();
    expect(host.waiting()).toEqual([]);
  });

  it('asks for what is under a row that the user opens, with a row that says so', async () => {
    const { host } = await showTree();
    await toggle('Media');
    expect(host.asked()).toEqual([null, 2]);
    expect(host.openRows()).toEqual({ 2: true });
    expect(shownRows()).toEqual(['Docs', 'Media', 'Loading more rows', 'Nothing', 'readme']);
    await host.waiting()[0].answer();
    expect(shownRows()).toEqual([
      'Docs',
      'Media',
      'Photos',
      'file 200',
      'file 201',
      'Nothing',
      'readme',
    ]);
  });

  it('goes as deep as the user opens', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    await toggle('Photos');
    await serve(host);
    expect(host.asked()).toEqual([null, 2, 20]);
    expect(shownRows().slice(1, 6)).toEqual(['Media', 'Photos', ...names(300, 3)]);
    expect(rowSaying('file 300').getAttribute('aria-level')).toBe('3');
  });

  it('keeps what came when a row is closed, and asks for nothing when it is opened again', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    await toggle('Media');
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing', 'readme']);
    await toggle('Media');
    expect(shownRows()).toHaveLength(7);
    expect(host.asked()).toEqual([null, 2]);
  });

  it('gives up what is on its way for a row that is closed, and asks again', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await toggle('Media');
    expect(host.waiting()).toEqual([]);
    expect(host.calls[1].abortSignal.aborted).toBe(true);
    await toggle('Media');
    expect(host.asked()).toEqual([null, 2, 2]);
  });

  it('gives up what is on its way below a row that is closed', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await serve(host);
    await toggle('Photos');
    await toggle('Media');
    expect(host.calls[2].abortSignal.aborted).toBe(true);
  });

  it('asks for the rest as the user nears it', async () => {
    const { host } = await showTree((one) => one.height.set('60rem'));
    await toggle('Docs');
    await serve(host);
    expect(host.asked()).toEqual([null, 1, 1, 1]);
    expect(shownRows().filter((name) => name.startsWith('file'))).toEqual(names(100, 25));
  });

  it('works with a row whose id is 0', async () => {
    const { host } = await showTree((one) => {
      growing(one);
      one.server.set([folder(0, 'Zero'), ...files(0, 12, 500)]);
    });
    await toggle('Zero');
    await serve(host);
    expect(shownRows()).toEqual(['Zero', ...names(500, 10), 'Show 2 more']);
    cellSaying('Show 2 more').click();
    await settle();
    await serve(host);
    expect(shownRows()).toEqual(['Zero', ...names(500, 12)]);
    expect(host.asked()).toEqual([null, 0, 0]);
  });

  it('has no button once a content came empty', async () => {
    const { host } = await showTree((one) => one.hasCounts.set(false));
    expect(toggleOf('Nothing')).not.toBeNull();
    await toggle('Nothing');
    await serve(host);
    expect(toggleOf('Nothing')).toBeNull();
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing', 'readme']);
  });

  it('works with the keys of a tree', async () => {
    const { host } = await showTree();
    cellSaying('Media').focus();
    await press('{ArrowRight}');
    await serve(host);
    expect(shownRows()).toHaveLength(7);
    await press('{ArrowDown}{ArrowLeft}');
    expect(active()).toBe(cellSaying('Media'));
    await press('{ArrowLeft}');
    expect(shownRows()).toHaveLength(4);
  });
});

describe('remote tree: rows that are open from the start', () => {
  it('asks for them one at a time, the topmost first', async () => {
    const { host } = await showTree((one) => one.areOpen.set(true));
    expect(host.waiting().map(({ of }) => of)).toEqual([1]);
    await host.waiting()[0].answer();
    // Docs has more, which is in reach.
    expect(host.asked()).toEqual([null, 1, 1]);
  });

  it('asks only for what fills the view when 500 rows are open', async () => {
    const folders = Array.from({ length: 500 }, (_, index) => folder(1000 + index, `f${index}`));
    const { host } = await askTree((one) => {
      one.server.set([...folders, ...folders.flatMap(({ id }) => files(id, 3, id * 10))]);
      one.areOpen.set(true);
    });
    await host.waiting()[0].answer({ rows: folders, total: 500 });
    await serve(host);
    expect(host.calls.length).toBeGreaterThan(3);
    expect(host.calls.length).toBeLessThan(20);
  });

  it('waits for the user in a grid as tall as its rows', async () => {
    const { host } = await showTree((one) => {
      growing(one);
      one.areOpen.set(true);
    });
    expect(host.asked()).toEqual([null]);
    expect(shownRows()).toEqual([
      'Docs',
      'Show 10 more',
      'Media',
      'Show 3 more',
      'Nothing',
      'readme',
    ]);
    cellSaying('Show 3 more').click();
    await settle();
    await serve(host);
    expect(host.asked()).toEqual([null, 2]);
  });

  it('asks in such a grid for the first block of what the user opens', async () => {
    const { host } = await showTree(growing);
    await toggle('Docs');
    await serve(host);
    expect(host.asked()).toEqual([null, 1]);
    expect(shownRows()[1 + BLOCK]).toBe('Show 10 more');
  });

  it('opens every row that has a button with one command, and closes them', async () => {
    const { host } = await showTree((one) => one.height.set('80rem'));
    host.api.openAllRows();
    await settle();
    await serve(host);
    expect(host.openRows()).toEqual({ 1: true, 2: true });
    expect(host.asked()).toEqual([null, 1, 1, 1, 2]);
    // What came later follows "rowsOpenByDefault".
    expect(cellSaying('Photos').getAttribute('aria-expanded')).toBe('false');
    host.api.closeAllRows();
    await settle();
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing', 'readme']);
  });
});

describe('remote tree: what is announced', () => {
  it('says the count of a row at once when the app gives it', async () => {
    const { host } = await showTree();
    await toggle('Media');
    expect(announcement()).toBe('Media open, 3 rows');
    await serve(host);
    expect(announcement()).toBe('Media open, 3 rows');
  });

  it('says how many came when nobody knew', async () => {
    const { host } = await showTree((one) => one.hasCounts.set(false));
    await toggle('Media');
    await serve(host);
    expect(announcement()).toBe('3 of 3 rows loaded');
  });

  it('says how many are here when a row is opened again and nobody knows how many it has', async () => {
    const { host } = await showTree((one) => {
      growing(one);
      one.hasCounts.set(false);
      one.hasTotals.set(false);
    });
    await toggle('Docs');
    await serve(host);
    await toggle('Docs');
    expect(announcement()).toBe('Docs closed');
    await toggle('Docs');
    expect(announcement()).toBe('10 rows loaded');
    expect(host.asked()).toEqual([null, 1]);
  });

  it('says that a row has nothing under it, and focus goes to that row', async () => {
    const { host } = await showTree((one) => one.hasCounts.set(false));
    cellSaying('Nothing').focus();
    await press('{Enter}{ArrowDown}');
    expect(active()).toBe(cellSaying('Loading more rows'));
    await serve(host);
    expect(announcement()).toBe('Nothing has no rows');
    expect(active()).toBe(cellSaying('Nothing'));
  });

  it('says that also when the app said that there were some', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await host.waiting()[0].answer({ rows: [], total: 0 });
    expect(announcement()).toBe('Media has no rows');
  });

  it('says that rows are loading only when it takes long', async () => {
    fakeDelays();
    const { host } = await showTree();
    await toggle('Media');
    await elapse(600);
    expect(announcement()).toBe('Loading more rows');
    await serve(host);
    expect(announcement()).toBe('3 of 3 rows loaded');
  });
});

describe('remote tree: a load that fails', () => {
  it('says so in its row, which tries again', async () => {
    const { host, errors } = await showTree();
    await toggle('Media');
    cellSaying('Loading').focus();
    await host.waiting()[0].fail();
    expect(errors).toEqual([new Error('offline')]);
    expect(shownRows()[2]).toBe('More rows could not be loaded Try again');
    expect(announcement()).toBe('More rows could not be loaded');
    await press('{Enter}');
    await serve(host);
    expect(active()).toBe(cellSaying('Photos'));
  });

  it('leaves the other rows alone', async () => {
    const { host } = await showTree();
    await toggle('Media');
    await host.waiting()[0].fail();
    await toggle('Docs');
    await host.waiting()[0].answer();
    expect(shownRows()).toContain('file 100');
    expect(rowSaying('More rows')).toBeDefined();
  });
});

describe('remote tree: the row for what is not here', () => {
  it('is one level deeper than its row, and Left goes to that row', async () => {
    const { host } = await showTree(growing);
    await toggle('Docs');
    await serve(host);
    expect(rowSaying('Show 10 more').getAttribute('aria-level')).toBe('2');
    cellSaying('Show 10 more').focus();
    await press('{ArrowLeft}');
    expect(active()).toBe(cellSaying('Docs'));
  });

  it('gives focus to the first row that came', async () => {
    const { host } = await showTree(growing);
    await toggle('Docs');
    await serve(host);
    cellSaying('Show 10 more').focus();
    await press('{Enter}');
    await serve(host);
    expect(active()).toBe(cellSaying('file 110'));
    expect(announcement()).toBe('20 of 25 rows loaded');
    expect(shownRows()).toContain('Show 5 more');
  });

  it('gives focus to the row that closes', async () => {
    const { host } = await showTree(growing);
    await toggle('Docs');
    await serve(host);
    cellSaying('Show 10 more').focus();
    host.openRows.set({});
    await settle();
    expect(active()).toBe(cellSaying('Docs'));
  });

  it('does not say how many when nobody knows', async () => {
    const { host } = await showTree((one) => {
      growing(one);
      one.hasCounts.set(false);
      one.hasTotals.set(false);
    });
    await toggle('Docs');
    await serve(host);
    expect(shownRows()[1 + BLOCK]).toBe('Show more');
  });
});

describe('remote tree: what the rows are for assistive technology', () => {
  it('says how many rows there are by the server, then by the app', async () => {
    const { host } = await showTree(growing);
    await toggle('Docs');
    await serve(host);
    expect(rowSaying('file 100').getAttribute('aria-setsize')).toBe('25');
    expect(rowSaying('Docs').getAttribute('aria-setsize')).toBe('4');
    expect(treegrid().getAttribute('aria-rowcount')).toBe('-1');
  });

  it('knows the count of all the rows when nothing is missing among those shown', async () => {
    const { host } = await showTree();
    expect(treegrid().getAttribute('aria-rowcount')).toBe('5');
    await toggle('Media');
    await serve(host);
    expect(treegrid().getAttribute('aria-rowcount')).toBe('8');
  });

  it('counts the rows, not those at the top, in what is known of the total', async () => {
    const { host } = await askTree();
    await host.waiting()[0].answer({ rows: ENTRIES.slice(0, 4), total: 4, rowCount: 34 });
    expect(host.api).toBeDefined();
    expect(document.querySelector('wj-grid-status-bar')!.textContent).toContain('34');
  });
});
