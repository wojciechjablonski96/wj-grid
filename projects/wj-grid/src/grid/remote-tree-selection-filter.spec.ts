import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { announcement, elapse, fakeDelays, press, settle } from './testing/grid-dom';
import {
  byName,
  cellsNamed,
  DOCS,
  filter,
  MEDIA,
  open,
  PHOTOS,
  pick,
  picked,
  rowOf,
  showFiles,
  stateOf,
} from './testing/tree-selecting';
import { files, folder, serve } from './testing/tree-server';

/* The same under a filter, and with many rows at once (#885, D13). */

const T = WJ_GRID_EN.texts;

describe('remote tree: selecting under a filter', () => {
  it('blocks a row that is there for others, until all below it is here', async () => {
    fakeDelays();
    const host = await showFiles();
    await filter(host, byName('file 30'));
    expect(stateOf('Media')).toBe('none, disabled');
    await pick('Media');
    await elapse();
    expect(picked(host)).toEqual([]);
    expect(announcement()).toContain(T.rowTreeNotLoaded);
    const problem = rowOf('Media').querySelector<HTMLElement>('[data-wj-grid-problem]');
    expect(problem?.dataset['wjGridProblem']).toBe(T.rowTreeNotLoaded);
    await serve(host);
    expect(stateOf('Media')).toBe('none');
    await pick('Media');
    expect(picked(host)).toEqual([300, 301, 302]);
    expect(stateOf('Media')).toBe('some');
    await pick('Media');
    expect(picked(host)).toEqual([]);
  });

  it('says on a card too why its row cannot be selected', async () => {
    const host = await showFiles((one) => one.cardBelow.set(5000));
    await filter(host, byName('file 30'));
    const blocked = document.querySelector<HTMLElement>('.sizer [aria-disabled=true]')!;
    const problem = blocked.closest<HTMLElement>('[data-wj-grid-problem]');
    expect(problem?.dataset['wjGridProblem']).toBe(T.rowTreeNotLoaded);
    await serve(host);
    expect(document.querySelector('.sizer input[aria-disabled=true]')).toBeNull();
  });

  it('unselects the matches of one that is read in part', async () => {
    const host = await showFiles();
    await filter(host, byName('file 1'));
    await host.waiting()[0].answer();
    await pick('file 101');
    expect(stateOf('Docs')).toBe('some');
    await pick('Docs');
    expect(picked(host)).toEqual([]);
    expect(stateOf('Docs')).toBe('none, disabled');
  });

  it('means the whole of a row that matches, also after the filter is cleared', async () => {
    const host = await showFiles();
    await filter(host, byName('Photos'));
    await serve(host);
    await pick('Photos');
    expect(picked(host)).toEqual([PHOTOS]);
    await filter(host, {});
    await open(host, MEDIA, PHOTOS);
    await serve(host);
    expect(picked(host)).toEqual([PHOTOS, 300, 301, 302]);
  });

  it('takes the key out of a row selected before it was there only for others', async () => {
    const host = await showFiles();
    await pick('Media');
    await filter(host, byName('file 30'));
    await serve(host);
    // The rows under it are new, and it does not decide for them.
    expect(picked(host)).toEqual([MEDIA]);
    expect(stateOf('Media')).toBe('some');
    await pick('Media');
    expect(picked(host)).toEqual([]);
  });

  it('looks above the rows that are there for others', async () => {
    const host = await showFiles((one) =>
      one.server.set([
        folder(1, 'old'),
        folder(2, 'between', 1),
        folder(3, 'older', 2),
        folder(4, 'plain'),
        ...files(4, 1, 100),
      ]),
    );
    host.filters.set(byName('old'));
    await settle();
    await host.waiting()[0].answer();
    await pick('old');
    await serve(host);
    expect(picked(host)).toEqual([1, 3]);
  });
});

describe('remote tree: selecting many', () => {
  it('selects the rows here with Ctrl+A, without those there for others', async () => {
    fakeDelays();
    const host = await showFiles();
    await filter(host, byName('file 30'));
    await serve(host);
    cellsNamed('file 300')[0].focus();
    await press('{Control>}a{/Control}');
    await elapse();
    expect(picked(host)).toEqual([300, 301, 302]);
    expect(announcement()).toContain(T.rowsSelected(3, 0));
    await press('{Control>}a{/Control}');
    expect(picked(host)).toEqual([]);
  });

  it('selects the top rows as a whole with selectAll', async () => {
    const host = await showFiles();
    host.api.selectAll();
    await open(host, MEDIA);
    expect(picked(host)).toEqual([1, MEDIA, 3, 4, PHOTOS, 200, 201]);
  });

  it('never takes an open row alone in a range', async () => {
    const host = await showFiles();
    await open(host, MEDIA);
    await pick('Docs');
    await pick('Media', true);
    expect(picked(host)).toEqual([DOCS, MEDIA, PHOTOS, 200, 201]);
    expect(stateOf('Media')).toBe('all');
  });

  it('passes over the row for what is not here in a range', async () => {
    const host = await showFiles();
    await open(host, DOCS);
    await pick('file 109');
    await pick('Media', true);
    expect(picked(host)).toEqual([MEDIA, 109]);
  });

  it('says why a range takes nothing of a closed row there for others', async () => {
    fakeDelays();
    const host = await showFiles();
    await filter(host, byName('file'));
    rowOf('Docs').querySelector<HTMLElement>('[data-wj-grid-tree-toggle]')!.click();
    await settle();
    await pick('Docs', true);
    await elapse();
    expect(picked(host)).toEqual([]);
    expect(announcement()).toContain(T.rowTreeNotLoaded);
  });
});
