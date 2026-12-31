import type { WjGridNote } from '../../core/model/wj-grid-note';
import { inOneLine, noteIndexOf, wholeTextOf } from './note-index';

function noteIn(notes: readonly WjGridNote[], rowKey: unknown, columnId = 'name'): string | null {
  const note = noteIndexOf(notes).get(rowKey)?.get(columnId);
  return note ? wholeTextOf(note) : null;
}

describe('noteIndexOf (#892, D2)', () => {
  it('finds a note by its row and its column', () => {
    const notes = [
      { rowKey: 1, columnId: 'name', text: 'Ask Bob' },
      { rowKey: 1, columnId: 'city', text: 'Moved' },
      { rowKey: 2, columnId: 'name', text: 'Left' },
    ];
    expect(noteIn(notes, 1)).toBe('Ask Bob');
    expect(noteIn(notes, 1, 'city')).toBe('Moved');
    expect(noteIn(notes, 2)).toBe('Left');
    expect(noteIn(notes, 2, 'city')).toBeNull();
    expect(noteIn(notes, 3)).toBeNull();
  });

  it('has the byline as the last line', () => {
    const note = { rowKey: 1, columnId: 'name', text: 'One\nTwo', byline: 'Anna, 30 Dec' };
    expect(noteIn([note], 1)).toBe('One\nTwo\nAnna, 30 Dec');
  });

  it.each(['', '  ', undefined])('has no line for the byline %j', (byline) => {
    expect(noteIn([{ rowKey: 1, columnId: 'name', text: 'One', byline }], 1)).toBe('One');
  });

  it('leaves out the spaces and the empty lines around a text', () => {
    const note = { rowKey: 1, columnId: 'name', text: '\n One\n\n', byline: ' Anna ' };
    expect(noteIn([note], 1)).toBe('One\nAnna');
  });

  it('counts the last of two notes for one cell', () => {
    const notes = [
      { rowKey: 1, columnId: 'name', text: 'Old' },
      { rowKey: 1, columnId: 'name', text: 'New' },
    ];
    expect(noteIn(notes, 1)).toBe('New');
  });

  it('ignores a note whose text is blank, with a byline too', () => {
    const notes = [
      { rowKey: 1, columnId: 'name', text: 'Old' },
      { rowKey: 1, columnId: 'name', text: ' \n ', byline: 'Anna' },
      { rowKey: 2, columnId: 'name', text: '' },
    ];
    expect(noteIn(notes, 1)).toBe('Old');
    expect(noteIn(notes, 2)).toBeNull();
  });

  it('takes a byline that is null, as a server may write it', () => {
    const fromJson = JSON.parse(
      '[{ "rowKey": 1, "columnId": "name", "text": "Old", "byline": null }]',
    ) as WjGridNote[];
    expect(noteIn(fromJson, 1)).toBe('Old');
  });

  it('tells a number from its text, and an object from an equal one', () => {
    const row = { id: 1 };
    const notes = [
      { rowKey: 1, columnId: 'name', text: 'Number' },
      { rowKey: '1', columnId: 'name', text: 'Text' },
      { rowKey: row, columnId: 'name', text: 'Object' },
    ];
    expect(noteIn(notes, 1)).toBe('Number');
    expect(noteIn(notes, '1')).toBe('Text');
    expect(noteIn(notes, row)).toBe('Object');
    expect(noteIn(notes, { id: 1 })).toBeNull();
  });
});

describe('inOneLine (#892, D4)', () => {
  it('has a comma for each line break, also after a space and for an empty line', () => {
    expect(inOneLine('Check with them \r\nby Friday\n \nAnna')).toBe(
      'Check with them, by Friday, Anna',
    );
  });
});
