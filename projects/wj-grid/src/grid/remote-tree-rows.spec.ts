import { WJ_GRID_EN, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { gridPortsOf } from '../core/services/grid-ports';
import { clipboardEvent } from './testing/clipboard';
import {
  announcement,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  liveRegionText,
  press,
  settle,
} from './testing/grid-dom';
import {
  ENTRIES,
  type Entry,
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
} from './testing/tree-server';

/* What the user does with rows of a tree that are not all here (#885, D10 to D14). */

const T = WJ_GRID_EN.texts;
const HANDLE: WjGridColumn<Entry> = { id: 'handle', header: 'Move', rowHandle: true };
const NUMBER: WjGridColumn<Entry> = { id: 'number', header: 'Row number', rowNumber: true };

const withColumn =
  (column: WjGridColumn<Entry>) =>
  (host: TreeServerHost): void =>
    host.columns.update((columns) => [...columns, column]);

/** Docs is open with 10 of its 25 files, in a grid as tall as its rows. */
async function showDocs(configure: (host: TreeServerHost) => void = () => undefined) {
  const server = await showTree((host) => {
    growing(host);
    configure(host);
  });
  await toggle('Docs');
  await serve(server.host);
  return server;
}

describe('remote tree: selection', () => {
  it('leaves out the row for what is not here', async () => {
    const { host } = await showDocs((one) => one.rowSelection.set('multiple'));
    cellSaying('file 109').focus();
    await press(' {Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selectedKeys()).toEqual([109, 2]);
    expect(rowSaying(T.showMore(10)).getAttribute('aria-selected')).toBeNull();
  });

  it('takes the rows here with Ctrl+A', async () => {
    const { host } = await showDocs((one) => one.rowSelection.set('multiple'));
    cellSaying('Docs').focus();
    await press('{Control>}a{/Control}');
    expect(host.selectedKeys()).toHaveLength(4 + 10);
  });
});

describe('remote tree: marked cells', () => {
  it('are copied with an empty line for what is not here', async () => {
    await showDocs((one) => one.hasCellSelection.set(true));
    cellSaying('file 109').focus();
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    const data = new DataTransfer();
    document.activeElement!.dispatchEvent(clipboardEvent('copy', data));
    await settle();
    expect(data.getData('text/plain').split(/\r?\n/)).toEqual(['file 109', '', 'Media']);
  });
});

describe('remote tree: rows that move', () => {
  const movable = (host: TreeServerHost): void => {
    host.movesRows.set(true);
    withColumn(HANDLE)(host);
  };

  async function hold(name: string): Promise<void> {
    rowSaying(name).querySelector<HTMLElement>('[data-wj-grid-cell]:last-child')!.focus();
    await settle();
    await press('{Enter}');
  }

  it('has handles, and goes to another place of its parent', async () => {
    const { host } = await showDocs(movable);
    await hold('file 101');
    // The first place up is under the row above.
    await press('{ArrowUp}{ArrowUp}{Enter}');
    expect(host.moves).toHaveLength(1);
    expect(shownRows().slice(1, 3)).toEqual(['file 101', 'file 100']);
  });

  it('shows the row for what is not here as moving with its row', async () => {
    await showDocs(movable);
    await hold('Docs');
    const isMoving = (name: string): boolean => rowSaying(name).classList.contains('moving');
    expect(['Docs', 'file 100', T.showMore(10), 'Media'].map(isMoving)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('says no number of rows under a parent that is not all here', async () => {
    fakeDelays();
    await showDocs(movable);
    await hold('file 101');
    await elapse();
    expect(liveRegionText()).toContain('position 2 in Docs');
  });

  it('goes over the row for what is not here', async () => {
    const { host } = await showDocs(movable);
    await hold('readme');
    await press('{Home}{Enter}');
    expect(host.moves).toHaveLength(1);
    expect(shownRows()[0]).toBe('readme');
    expect(shownRows()).toContain(T.showMore(10));
  });

  it('goes into a row that nobody opened, which is read when it is', async () => {
    const { host } = await showTree(movable);
    host.remote.update((rows) => rows.map((row) => (row.id === 4 ? { ...row, folder: 2 } : row)));
    await settle();
    expect(shownRows()).toEqual(['Docs', 'Media', 'Nothing']);
    await toggle('Media');
    await serve(host);
    expect(shownRows()).toContain('Photos');
  });
});

/** The table, and whether the console said that rows are missing. */
function readTable({ api }: TreeServerHost) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  warn.mockClear();
  const { rows } = api.getTable();
  const isPartial = warn.mock.calls.some(([text]) => String(text).includes('getTable()'));
  warn.mockRestore();
  return { names: rows.map(({ cells }) => cells[0].text), isPartial };
}

describe('remote tree: getTable()', () => {
  it('has the rows here, open or closed, and says that some are missing', async () => {
    const { host } = await showDocs();
    await toggle('Docs');
    const { names, isPartial } = readTable(host);
    expect(names).toHaveLength(4 + 10);
    expect(names).toContain('file 109');
    expect(isPartial).toBe(true);
  });

  it('is not said to be partial when every row is here', async () => {
    const { host } = await showTree((one) => {
      one.areOpen.set(true);
      one.server.set([folder(1, 'Docs'), ...files(1, 2, 100)]);
    });
    await serve(host);
    expect(readTable(host)).toEqual({ names: ['Docs', 'file 100', 'file 101'], isPartial: false });
  });
});

describe('remote tree: find', () => {
  it('finds the rows here, under closed ones too, and says that others are not', async () => {
    const { host } = await showDocs();
    await toggle('Docs');
    const { find } = gridPortsOf(host.grid())!;
    expect(find.rows()).toHaveLength(4 + 10);
    expect(find.hasMoreRows()).toBe(true);
    expect(find.show(find.rows()[1], 'name')).toBe(true);
    await settle();
    expect(shownRows()[1]).toBe('file 100');
  });
});

describe('remote tree: row numbers', () => {
  const numbers = (): readonly string[] =>
    Array.from(gridElement().querySelectorAll('.sizer .wj-grid-row-number'), (one) =>
      one.textContent!.trim(),
    );

  it('count the rows here, under closed ones too', async () => {
    const { host } = await showDocs(withColumn(NUMBER));
    expect(numbers()).toEqual([
      ...Array.from({ length: 11 }, (_, i) => String(i + 1)),
      '12',
      '13',
      '14',
    ]);
    await toggle('Docs');
    await serve(host);
    expect(numbers()).toEqual(['1', '12', '13', '14']);
  });

  it('are left out after the first page, as nobody knows how many came before', async () => {
    const { host } = await showTree((one) => {
      withColumn(NUMBER)(one);
      one.paginator.set('pages');
    });
    expect(numbers()).toEqual(['1', '2']);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect(numbers()).toEqual(['', '']);
  });
});

describe('remote tree: cards', () => {
  it('asks for more with a card, which says who the rows belong to', async () => {
    const { host } = await showTree((one) => {
      growing(one);
      one.cardBelow.set(5000);
    });
    await frames(2);
    await toggle('Docs');
    await serve(host);
    cellSaying(T.showMore(10)).click();
    await settle();
    await serve(host);
    expect(announcement()).toBe(T.rowsLoaded(20, 25));
    expect(host.asked()).toEqual([null, 1, 1]);
    expect(host.server()).toBe(ENTRIES);
  });
});
