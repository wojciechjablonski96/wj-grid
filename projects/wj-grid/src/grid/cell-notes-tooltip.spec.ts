import { userEvent } from 'vitest/browser';
import { isLeftOf } from './testing/drawn-text';
import { cell, gridElement, press, settle } from './testing/grid-dom';
import { AGE, CITY, type NotesHost, note, showNotes } from './testing/notes-host';

/* The note of a cell in the tooltip of the grid (#892, D5). */

function lines(): HTMLElement[] {
  return [...gridElement().querySelectorAll<HTMLElement>('.tooltip:popover-open > *')];
}

const texts = (): string[] => lines().map((line) => line.innerText);

async function goTo(row: number, column: number): Promise<void> {
  cell(row, column).focus();
  await settle();
}

async function write(host: NotesHost, text: string | null): Promise<void> {
  host.notes.set(text === null ? [] : [note(1, 'city', text)]);
  await settle();
}

describe('the note in the tooltip (#892, D5)', () => {
  it('shows with the focus, its byline on a line of its own', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'One\nTwo', 'Anna, 30 Dec')]));
    await goTo(3, CITY);
    expect(texts()).toEqual(['One\nTwo\nAnna, 30 Dec']);
    await goTo(2, CITY);
    expect(texts()).toEqual([]);
  });

  it('shows under the pointer, on a cell with a template too', async () => {
    await showNotes((h) => h.notes.set([note(1, 'age', 'Check')]));
    await userEvent.hover(document.getElementById('outside')!);
    await userEvent.hover(cell(3, AGE));
    // It shows after half a second, and later on a busy machine.
    await vi.waitFor(() => expect(texts()).toEqual(['Check']), { timeout: 5000 });
  });

  it('comes after the text that is cut off and the problem', async () => {
    const long = 'A city with a very long name '.repeat(8).trim();
    await showNotes((h) => {
      h.rows.update((rows) => rows.map((row) => ({ ...row, city: long })));
      h.city.set({ width: 8, cellError: () => 'Not a city' });
      h.notes.set([note(1, 'city', 'Check')]);
    });
    await goTo(3, CITY);
    expect(texts()).toEqual([long, 'Not a city', 'Check']);
  });

  it('comes after the text alone, or the problem alone', async () => {
    const { host } = await showNotes((h) => {
      h.city.set({ cellError: () => 'Not a city' });
      h.notes.set([note(1, 'city', 'Check')]);
    });
    await goTo(3, CITY);
    expect(texts()).toEqual(['Not a city', 'Check']);
    host.city.set({ width: 3 });
    host.rows.update((rows) => rows.map((row) => ({ ...row, city: 'Montevarchi' })));
    await settle();
    await goTo(2, CITY);
    await goTo(3, CITY);
    expect(texts()).toEqual(['Montevarchi', 'Check']);
  });

  it('is cut after six lines, and nothing else is', async () => {
    const problem = 'Not a city. '.repeat(60).trim();
    await showNotes((h) => {
      h.city.set({ cellError: () => problem });
      h.notes.set([note(0, 'city', 'Line'), note(1, 'city', 'Line\n'.repeat(12))]);
    });
    await goTo(2, CITY);
    const oneLine = lines()[1].clientHeight;
    await goTo(3, CITY);
    const [first, second] = lines();
    expect(second.textContent.split('\n')).toHaveLength(12);
    expect(second.clientHeight / oneLine).toBeCloseTo(6, 1);
    expect(first.clientHeight).toBeGreaterThan(second.clientHeight);
    expect(first.scrollHeight).toBe(first.clientHeight);
  });

  it('follows the note of the focused cell', async () => {
    const { host } = await showNotes();
    await goTo(3, CITY);
    expect(texts()).toEqual([]);
    await write(host, 'One');
    expect(texts()).toEqual(['One']);
    await write(host, 'Two');
    expect(texts()).toEqual(['Two']);
    await write(host, null);
    expect(texts()).toEqual([]);
  });

  it('stays closed after Escape when the same notes come again', async () => {
    const { host } = await showNotes((h) => h.notes.set([note(1, 'city', 'One')]));
    await goTo(3, CITY);
    await press('{Escape}');
    expect(texts()).toEqual([]);
    await write(host, 'One');
    expect(texts()).toEqual([]);
    await write(host, 'Two');
    expect(texts()).toEqual(['Two']);
  });

  it('does not show while the cell is edited', async () => {
    const { host } = await showNotes((h) => h.city.set({ editable: true }));
    await goTo(3, CITY);
    await press('{F2}');
    await write(host, 'One');
    expect(texts()).toEqual([]);
    await press('{Escape}');
    expect(texts()).toEqual(['One']);
  });

  it('reads each line in its own order', async () => {
    await showNotes((h) => h.notes.set([note(1, 'city', 'בדיקה', '30 Dec, Anna.')]));
    await goTo(3, CITY);
    const tip = gridElement().querySelector('.tooltip-note')!;
    expect(isLeftOf(tip, '30', 'Anna')).toBe(true);
    expect(isLeftOf(tip, 'Anna', '.')).toBe(true);
  });

  it('is not that of a data row on a pinned row with its key', async () => {
    await showNotes((h) => {
      h.pinned.set([h.rows()[1]]);
      h.notes.set([note(1, 'city', 'Check')]);
    });
    await goTo(2, CITY);
    expect(texts()).toEqual([]);
    await goTo(4, CITY);
    expect(texts()).toEqual(['Check']);
  });
});
