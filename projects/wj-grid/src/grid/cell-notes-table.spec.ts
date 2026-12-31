import { type NotesHost, note, showNotes } from './testing/notes-host';
import { settle } from './testing/grid-dom';

/* The notes in what `getTable` gives (#892, D12). */

const CHECK = note(1, 'city', 'Check', 'Anna, 30 Dec');

const notesIn = (host: NotesHost, columnIds?: readonly string[]): unknown =>
  host.api
    .getTable({ columnIds })
    .rows.map(({ cells }) => cells.map((cell) => ('note' in cell ? cell.note : '')).join('|'));

describe('the notes in the table (#892, D12)', () => {
  it('are with their cells, the byline as the last line', async () => {
    const { host } = await showNotes((h) => h.notes.set([CHECK]));
    expect(notesIn(host)).toEqual(['||', '|Check\nAnna, 30 Dec|', '||', '||']);
  });

  it('are only those of the columns of the table', async () => {
    const { host } = await showNotes((h) => h.notes.set([CHECK]));
    expect(notesIn(host, ['city'])).toEqual(['', 'Check\nAnna, 30 Dec', '', '']);
    expect(notesIn(host, ['name', 'age'])).toEqual(['|', '|', '|', '|']);
  });

  it('are not on a covered cell, a pinned row or a group', async () => {
    const { host } = await showNotes((h) => {
      h.notes.set([note(1, 'city', 'City'), note(1, 'age', 'Covered'), note(7, 'city', 'Pinned')]);
      h.city.set({ spanColumns: ({ id }) => (id === 1 ? ['age'] : []) });
      h.pinned.set([{ id: 7, name: 'Pinned', age: 1, city: 'Top' }]);
    });
    expect(notesIn(host)).toEqual(['||', '||', '|City|', '||', '||']);
    host.isGrouped.set(true);
    await settle();
    expect((notesIn(host) as string[]).filter((line) => /[a-z]/i.test(line))).toHaveLength(1);
  });

  it('are those of the rows that are asked for too, and none of a row that is one cell', async () => {
    const { host } = await showNotes((h) => {
      h.notes.set([CHECK, note(2, 'city', 'Notice')]);
      h.fullWidth.set([2]);
    });
    expect(notesIn(host)).toEqual(['||', '|Check\nAnna, 30 Dec|', '||']);
    const { rows } = host.api.getTable({ rows: [host.rows()[1]] });
    expect(rows.map(({ cells }) => cells[1].note)).toEqual(['Check\nAnna, 30 Dec']);
  });

  it('go with the component', async () => {
    const { host } = await showNotes((h) => h.notes.set([CHECK]));
    host.hasNotes.set(false);
    await settle();
    expect(notesIn(host)).toEqual(['||', '||', '||', '||']);
  });
});
