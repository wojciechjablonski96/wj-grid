import { headerOf, rowsOf } from './pdf-rows';
import { rowOf, tableOf } from './xlsx-files.testing';

const two = {
  columns: [
    { id: 'a', header: 'Name', width: 5 },
    { id: 'b', header: 'Price', width: 5 },
  ],
};

describe('the rows of a PDF', () => {
  it('has the header over its column, at the side of its numbers', () => {
    const table = tableOf([rowOf([{ text: 'Ada' }, { text: '€3', value: 3 }])], two);
    expect(headerOf(table)).toEqual({
      kind: 'header',
      isBold: true,
      level: 0,
      holdsNext: false,
      cells: [
        { text: 'Name', isNumber: false },
        { text: 'Price', isNumber: true },
      ],
    });
  });

  it('leaves out what a closed group hides', () => {
    const table = tableOf([
      rowOf([{ text: 'Italy' }], { kind: 'group', isOpen: false }),
      rowOf([{ text: 'Rome' }], { level: 1 }),
      rowOf([{ text: 'Spain' }], { kind: 'group' }),
    ]);
    expect(rowsOf(table).map(({ cells }) => cells[0].text)).toEqual(['Italy', 'Spain']);
  });

  it('has the labels of the outermost groups as headers, and all summaries in bold', () => {
    const rows = rowsOf(
      tableOf([
        rowOf([{ text: 'Italy' }], { kind: 'group' }),
        rowOf([{ text: 'Rome' }], { kind: 'group', level: 1 }),
        rowOf([{ text: 'Ada' }], { level: 2 }),
        rowOf([{ text: 'Total' }], { kind: 'footer', level: 1 }),
      ]),
    );
    expect(rows.map(({ kind, isBold, holdsNext: isHolding }) => [kind, isBold, isHolding])).toEqual(
      [
        ['label', true, true],
        ['row', true, true],
        ['row', false, false],
        ['row', true, false],
      ],
    );
  });

  it('goes in down to the tenth level', () => {
    const rows = rowsOf(tableOf([rowOf([], { level: 4 }), rowOf([], { level: 14 })]));
    expect(rows.map(({ level }) => level)).toEqual([4, 10]);
  });

  it('has a cell for each column, also where the app left some out', () => {
    const [row] = rowsOf(tableOf([rowOf([{ text: 'Ada' }])], two));
    expect(row.cells).toEqual([
      { text: 'Ada', isNumber: false },
      { text: '', isNumber: false },
    ]);
  });

  it('keeps what the table had when it was read', () => {
    const cells = [{ text: 'Ada' }];
    const rows = [rowOf(cells)];
    const read = rowsOf(tableOf(rows));
    cells[0] = { text: 'Bob' };
    rows.pop();
    expect(read[0].cells[0].text).toBe('Ada');
  });
});
