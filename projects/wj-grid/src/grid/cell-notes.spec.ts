import { TestBed } from '@angular/core/testing';
import type { WjGridNote } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { boxOf, isLeftOf } from './testing/drawn-text';
import { cell, gridElement, headerCell, nextFrame, settle } from './testing/grid-dom';
import { AGE, CITY, NAME, NotesHost, markOf, marks, note, showNotes } from './testing/notes-host';

/* The marks of the cells with a note, and the notes in cards (#892, D2 to D4, D6). */

const labelOf = (of: HTMLElement): string | null | undefined =>
  markOf(of)?.getAttribute('aria-label');

/** What `aria-labelledby` reads for a cell, in order. */
function nameOf(of: HTMLElement): string {
  const ids = of.getAttribute('aria-labelledby')!.split(' ');
  const parts = ids.map((id) => document.getElementById(id));
  return parts
    .filter((part) => part !== null)
    .map((part) => part.getAttribute('aria-label') ?? part.textContent.trim())
    .join(' ');
}

async function write(host: NotesHost, ...notes: readonly WjGridNote[]): Promise<void> {
  host.notes.set(notes);
  await settle();
}

describe('the mark of a note (#892, D4)', () => {
  it('is an image named by the note, in the cell of its row and column', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'Check\nwith them', 'Anna, 30 Dec')]));
    const mark = markOf(cell(3, CITY))!;
    expect(mark.getAttribute('role')).toBe('img');
    expect(mark.getAttribute('aria-label')).toBe('Note: Check, with them, Anna, 30 Dec');
    expect(cell(3, CITY).textContent.trim()).toBe('C1');
    expect(cell(3, CITY).getAttribute('aria-description')).toBeNull();
    expect(marks()).toBe(1);
  });

  it('is in a cell with a template too', async () => {
    await showNotes((h) => h.notes.set([note(1, 'age', 'Check')]));
    expect(labelOf(cell(3, AGE))).toBe('Note: Check');
  });

  it('says only that there is one in a row header, whose description it is', async () => {
    await showNotes((h) => h.notes.set([note(1, 'name', 'Check', 'Anna')]));
    expect(labelOf(cell(3, NAME))).toBe('Has a note');
    expect(cell(3, NAME).getAttribute('aria-description')).toBe('Note: Check, Anna');
    expect(cell(2, NAME).getAttribute('aria-description')).toBeNull();
  });

  it('is in the name of a cell with the button of a tree', async () => {
    await showNotes((h) => {
      h.isTree.set(true);
      h.notes.set([note(1, 'name', 'Check')]);
    });
    expect(nameOf(cell(3, NAME))).toBe('P1 Has a note');
    expect(nameOf(cell(2, NAME))).toBe('P0');
  });

  it.each(['ltr', 'rtl'] as const)('is at the top, where the row ends, %s', async (dir) => {
    await showNotes((h) => {
      h.dir.set(dir);
      h.changed.set([1]);
      h.city.set({ cellError: () => 'Wrong' });
      h.notes.set([note(1, 'city', 'Check')]);
    });
    const at = cell(3, CITY).getBoundingClientRect();
    const box = markOf(cell(3, CITY))!.getBoundingClientRect();
    const [end, edge] = dir === 'ltr' ? [box.right, at.right] : [box.left, at.left];
    expect(end).toBeCloseTo(edge, 0);
    expect(box.top).toBeCloseTo(at.top, 0);
    expect([box.width, box.height]).toEqual([10, 10]);

    const changed = cell(3, CITY).querySelector('.cell-changed')!.getBoundingClientRect();
    const error = cell(3, CITY).querySelector('.cell-error')!.getBoundingClientRect();
    expect(changed.right <= box.left || changed.left >= box.right).toBe(true);
    expect(error.top).toBeGreaterThanOrEqual(box.bottom);
  });
});

describe('the mark is no part of the content (#892, D4)', () => {
  it('a column is fitted to its values as without a note', async () => {
    const { host } = await showNotes((h) => h.city.set({ resizable: true, width: 20 }));
    const fitted = async (): Promise<number> => {
      host.city.set({ resizable: true, width: 20 });
      await userEvent.dblClick(headerCell('City').querySelector('.resize-handle')!);
      await settle();
      return cell(3, CITY).getBoundingClientRect().width;
    };
    const wide = cell(3, CITY).getBoundingClientRect().width;
    const width = await fitted();
    expect(width).toBeLessThan(wide);
    await write(host, note(1, 'city', 'Check'));
    expect(await fitted()).toBeCloseTo(width, 1);
  });

  it('a text that is found is marked in the value of a card, not in its note', async () => {
    await showNotes((h) => {
      h.cards.set(true);
      h.found.set('C1');
      h.notes.set([note(1, 'city', 'Was C1 before')]);
    });
    const ranges = [...(CSS.highlights.get('wj-grid-find') ?? [])] as Range[];
    expect(ranges.map(String)).toEqual(['C1']);
    expect(ranges[0].startContainer.parentElement!.className).toBe('value-text');
  });
});

describe('the cells that can have a note (#892, D2, D3)', () => {
  it('are not those of the columns of the grid', async () => {
    await showNotes((h) => {
      h.hasControls.set(true);
      h.notes.set(['pick', 'move', 'number', 'city'].map((id) => note(1, id, 'Check')));
    });
    expect(cell(3, 5).textContent.trim()).toBe('2');
    expect(marks()).toBe(1);
    expect(markOf(cell(3, CITY))).not.toBeNull();
  });

  it('are not in a full-width row, a group or a pinned row with the key of a data row', async () => {
    await showNotes((h) => {
      h.fullWidth.set([2]);
      h.pinned.set([{ ...h.rows()[1], city: 'Pinned' }]);
      h.isGrouped.set(true);
      h.notes.set([note(1, 'city', 'One'), note(2, 'city', 'Two'), note('C0', 'city', 'Group')]);
    });
    expect(marks()).toBe(1);
    expect(gridElement().querySelector('.pinned-row .cell-note')).toBeNull();
  });

  it('are not under another cell', async () => {
    const { host } = await showNotes((h) => {
      h.city.set({ spanColumns: (row) => (row.id === 1 ? ['age'] : []) });
      h.notes.set([note(1, 'age', 'Covered'), note(2, 'age', 'Seen')]);
    });
    expect(marks()).toBe(1);
    host.city.set({});
    await settle();
    expect(marks()).toBe(2);
  });

  it('are each their own when they are joined over rows', async () => {
    await showNotes((h) => {
      h.rows.update((rows) => rows.map((row) => ({ ...row, city: 'Rome' })));
      h.city.set({ spanRows: true });
      h.notes.set([note(0, 'city', 'First'), note(1, 'city', 'Second')]);
    });
    expect([2, 3, 4].map((row) => labelOf(cell(row, CITY)))).toEqual([
      'Note: First',
      'Note: Second',
      undefined,
    ]);
  });

  it('are none for a row or a column that is not here, without a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await showNotes((h) => h.notes.set([note(99, 'city', 'Row'), note(1, 'other', 'Column')]));
    expect(marks()).toBe(0);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('a note follows its cell (#892, D2)', () => {
  it('when rows are sorted, columns moved and the row replaced', async () => {
    const { host } = await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    host.order.set(['name', 'age', 'city']);
    await settle();
    expect(labelOf(cell(4, 2))).toBe('Note: Check');

    host.rows.update((rows) => rows.map((row) => ({ ...row, city: 'New' })));
    await settle();
    expect(cell(4, 2).textContent.trim()).toBe('New');
    expect(labelOf(cell(4, 2))).toBe('Note: Check');
    expect(marks()).toBe(1);
  });

  it('by the row object without `rowId`', async () => {
    await showNotes((h) => {
      h.hasRowId.set(false);
      h.notes.set([note(h.rows()[1], 'city', 'Check')]);
    });
    expect(labelOf(cell(3, CITY))).toBe('Note: Check');
  });

  it('comes, changes and goes with the list', async () => {
    const { host } = await showNotes();
    expect(marks()).toBe(0);
    await write(host, note(1, 'city', 'One'));
    expect(labelOf(cell(3, CITY))).toBe('Note: One');
    await write(host, note(1, 'city', 'Two'));
    expect(labelOf(cell(3, CITY))).toBe('Note: Two');
    await write(host);
    expect(marks()).toBe(0);
  });
});

describe('a note in a card (#892, D6)', () => {
  const texts = (): string[] =>
    [...gridElement().querySelectorAll<HTMLElement>('.card-note')].map((line) => line.innerText);

  it('is under its value, with its lines', async () => {
    await showNotes((h) => {
      h.cards.set(true);
      h.notes.set([note(1, 'city', 'One\nTwo', 'Anna'), note(2, 'name', 'Title')]);
    });
    expect(texts()).toEqual(['Note: One\nTwo\nAnna', 'Note: Title']);
    const line = gridElement().querySelector<HTMLElement>('.card-note')!;
    const value = line.closest('dd')!.querySelector('.value-text')!;
    expect(value.textContent).toBe('C1');
    expect(line.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      value.getBoundingClientRect().bottom,
    );
  });

  it('reads as it was written on a page of the other direction, at the side of the page', async () => {
    await showNotes((h) => {
      h.cards.set(true);
      h.dir.set('rtl');
      h.notes.set([note(1, 'city', 'Check.', '30 Dec, Anna.')]);
    });
    const line = gridElement().querySelector<HTMLElement>('.card-note')!;
    expect(isLeftOf(line, 'Note', 'Check')).toBe(true);
    expect(isLeftOf(line, 'Check', '.')).toBe(true);
    expect(isLeftOf(line, '30', 'Anna')).toBe(true);
    expect(boxOf(line, '.').right).toBeCloseTo(line.getBoundingClientRect().right, 0);
  });

  it('is not in the card of a pinned row, nor in one of the app', async () => {
    const { host } = await showNotes((h) => {
      h.cards.set(true);
      h.rows.update((rows) => rows.slice(0, 1));
      h.pinned.set([{ ...h.rows()[0], city: 'Pinned' }]);
      h.notes.set([note(0, 'city', 'Check')]);
    });
    expect(gridElement().querySelectorAll('.card')).toHaveLength(2);
    expect(texts()).toEqual(['Note: Check']);
    host.hasOwnCard.set(true);
    await settle();
    await nextFrame();
    expect(texts()).toEqual([]);
  });
});

describe('wj-grid-notes (#892, D14)', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('is one for each grid: a second one is ignored', async () => {
    const { host } = await showNotes((h) => {
      h.hasSecond.set(true);
      h.notes.set([note(1, 'city', 'Of the first one')]);
    });
    expect(labelOf(cell(3, CITY))).toBe('Note: Of the first one');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('a second wj-grid-notes'));
    host.hasNotes.set(false);
    await settle();
    expect(marks()).toBe(0);
  });

  it('warns when `for` is not a grid', async () => {
    await showNotes((h) => h.target.set({}));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wj-grid-notes: `for` is not'));
    expect(marks()).toBe(0);
  });

  it('leaves a grid when it goes to another, and gives its place back', async () => {
    const { host } = await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    host.target.set({});
    await settle();
    expect(marks()).toBe(0);
    host.target.set(undefined);
    await settle();
    expect(marks()).toBe(1);
    host.hasNotes.set(false);
    await settle();
    expect(marks()).toBe(0);
  });

  it('outlives its grid', async () => {
    const { host } = await showNotes((h) => h.notes.set([note(1, 'city', 'Check')]));
    const other = TestBed.createComponent(NotesHost);
    other.componentInstance.hasNotes.set(false);
    await other.whenStable();
    host.target.set(other.componentInstance.grid());
    await settle();
    expect((other.nativeElement as HTMLElement).querySelectorAll('.cell-note')).toHaveLength(1);
    other.destroy();
    host.target.set(undefined);
    await settle();
    expect(marks()).toBe(1);
  });

  it('takes no room in the page', async () => {
    const { fixture } = await showNotes();
    const element = (fixture.nativeElement as HTMLElement).querySelector('wj-grid-notes')!;
    expect(getComputedStyle(element).display).toBe('contents');
  });
});
