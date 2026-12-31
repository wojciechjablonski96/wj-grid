import { settle } from './testing/grid-dom';
import {
  cellsNamed,
  DOCS,
  MEDIA,
  open,
  PHOTOS,
  pick,
  picked,
  range,
  readOn,
  showFiles,
  stateOf,
} from './testing/tree-selecting';
import { files, folder, serve } from './testing/tree-server';

/* Selecting the rows of a tree that a server gives (#885, D13), on a real grid. */

describe('remote tree: a selected row stands for all that is in it', () => {
  it('selects a row whose rows were never read, with one key', async () => {
    const host = await showFiles();
    await pick('Docs');
    expect(picked(host)).toEqual([DOCS]);
    expect(stateOf('Docs')).toBe('all');
    await pick('Docs');
    expect(picked(host)).toEqual([]);
  });

  it('selects the rows that come under a selected one, block by block', async () => {
    const host = await showFiles();
    await pick('Docs');
    await open(host, DOCS);
    expect(picked(host)).toEqual([DOCS, ...range(100, 10)]);
    await readOn(host);
    expect(picked(host)).toEqual([DOCS, ...range(100, 20)]);
    expect(stateOf('Docs')).toBe('all');
  });

  it('goes as deep as the rows that come', async () => {
    const host = await showFiles();
    await pick('Media');
    await open(host, MEDIA);
    await open(host, PHOTOS);
    expect(picked(host)).toEqual([MEDIA, PHOTOS, 200, 201, 300, 301, 302]);
  });

  it('says nothing, and writes nothing, for rows that come elsewhere', async () => {
    const host = await showFiles();
    await pick('Docs');
    const before = host.selectedKeys();
    await open(host, MEDIA);
    expect(host.selectedKeys()).toBe(before);
    expect(stateOf('Photos')).toBe('none');
  });

  it('selects under the keys that the app wrote before anything came', async () => {
    const host = await showFiles((one) => one.selectedKeys.set([MEDIA]));
    await open(host, MEDIA);
    expect(picked(host)).toEqual([MEDIA, PHOTOS, 200, 201]);
  });

  it('selects what the app adds under a selected row, or moves there', async () => {
    const host = await showFiles();
    await pick('Media');
    host.remote.update((rows) => [...rows, { ...folder(50, 'New', MEDIA) }, ...files(50, 1, 500)]);
    await settle();
    expect(picked(host)).toEqual([MEDIA, 50, 500]);
    host.remote.update((rows) => rows.map((row) => (row.id === 4 ? { ...row, folder: 50 } : row)));
    await settle();
    expect(picked(host)).toEqual([MEDIA, 4, 50, 500]);
  });

  it('selects all that is in a folder that moves under a selected row', async () => {
    const host = await showFiles();
    await open(host, MEDIA);
    await open(host, PHOTOS);
    await pick('Docs');
    host.remote.update((rows) =>
      rows.map((row) => (row.id === PHOTOS ? { ...row, folder: DOCS } : row)),
    );
    await settle();
    expect(picked(host)).toEqual([DOCS, PHOTOS, 300, 301, 302]);
    expect(stateOf('Docs')).toBe('all');
  });

  it('selects the rows that came while their page was not shown', async () => {
    const host = await showFiles((one) => {
      one.paginator.set('pages');
      one.pageSize.set(2);
    });
    await pick('Docs');
    host.openRows.set({ [DOCS]: true });
    await settle();
    const content = host.waiting().find(({ of }) => of === DOCS)!;
    host.pageIndex.set(1);
    await settle();
    await host
      .waiting()
      .find(({ of }) => of === null)!
      .answer();
    expect(cellsNamed('readme')).toHaveLength(1);
    await content.answer();
    host.pageIndex.set(0);
    await settle();
    await serve(host);
    expect(cellsNamed('file 100')).toHaveLength(1);
    expect(host.selectedKeys()).toContain(100);
    expect(stateOf('Docs')).toBe('all');
  });

  it('writes nothing when the rows of a selected one are read again', async () => {
    const host = await showFiles();
    await pick('Docs');
    await open(host, DOCS);
    const before = host.selectedKeys();
    host.sort.set([{ columnId: 'name', direction: 'asc' }]);
    await settle();
    await host.waiting()[0].answer();
    await host.waiting()[0].answer();
    expect(cellsNamed('file 100')).toHaveLength(1);
    expect(host.selectedKeys()).toBe(before);
  });

  it('keeps the key of a row that leaves a selected one', async () => {
    const host = await showFiles();
    await open(host, MEDIA);
    await pick('Media');
    host.remote.update((rows) =>
      rows.map((row) => (row.id === 200 ? { ...row, folder: DOCS } : row)),
    );
    await settle();
    expect(host.selectedKeys()).toContain(200);
  });

  it('leaves each row by itself with "self", and with one row at a time', async () => {
    const host = await showFiles((one) => one.treeSelection.set('self'));
    await pick('Docs');
    await open(host, DOCS);
    expect(picked(host)).toEqual([DOCS]);
    host.treeSelection.set('descendants');
    host.rowSelection.set('single');
    await open(host, MEDIA);
    await pick('Media');
    expect(picked(host)).toEqual([MEDIA]);
  });
});

describe('remote tree: unselecting', () => {
  it('takes out the rows above, and keeps the others that are here', async () => {
    const host = await showFiles();
    await pick('Media');
    await open(host, MEDIA);
    await pick('file 200');
    expect(picked(host)).toEqual([PHOTOS, 201]);
    expect(stateOf('Media')).toBe('some');
    // Photos is still selected as a whole.
    await open(host, PHOTOS);
    expect(picked(host)).toEqual([PHOTOS, 201, 300, 301, 302]);
  });

  it('takes out what was below and is not here any more', async () => {
    const host = await showFiles();
    await pick('Docs');
    await open(host, DOCS);
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    host.openRows.set({});
    await settle();
    await serve(host);
    expect(picked(host)).toEqual([DOCS, ...range(100, 10)]);
    await pick('Docs');
    expect(picked(host)).toEqual([]);
  });

  it('keeps the keys of rows that never came', async () => {
    const host = await showFiles((one) => one.selectedKeys.set([999]));
    await pick('Docs');
    await pick('Docs');
    expect(picked(host)).toEqual([999]);
  });

  it('keeps what is selected on another page', async () => {
    const host = await showFiles((one) => {
      one.paginator.set('pages');
      one.pageSize.set(2);
    });
    await pick('Docs');
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    await pick('readme');
    await pick('readme');
    expect(picked(host)).toEqual([DOCS]);
  });
});
