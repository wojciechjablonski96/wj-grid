import { pivotColumnId, pivotGroupId, readPivotColumnId } from './pivot-ids';

/* The ids of the made columns, which saved views have (#888, D5; #889, D4). */

const PATH = '[["year","2025"],["quarter",null]]';

describe('pivot ids', () => {
  it('are made of the path, the column and the total', () => {
    expect(pivotColumnId(PATH, 'hours', 'sum')).toBe(`pivot:[${PATH},"hours","sum"]`);
    expect(pivotColumnId('[]', null, null)).toBe('pivot:[[],null,null]');
    expect(pivotGroupId(PATH)).toBe(`pivot:${PATH}`);
  });

  it('are read as they were written', () => {
    expect(readPivotColumnId(pivotColumnId(PATH, 'hours', 'sum'))).toEqual({
      steps: [
        { columnId: 'year', key: '2025' },
        { columnId: 'quarter', key: null },
      ],
      columnId: 'hours',
      aggregate: 'sum',
    });
    const rows = { steps: [], columnId: null, aggregate: null };
    expect(readPivotColumnId(pivotColumnId('[]', null, null))).toEqual(rows);
  });

  it.each([
    ['of the app', 'hours'],
    ['of the labels', 'pivot:rows'],
    ['of a group of columns', pivotGroupId(PATH)],
    ['of a group whose path is empty', pivotGroupId('[]')],
    ['without JSON after the start', 'pivot:[[],'],
    ['with a path that is none', 'pivot:["year","hours","sum"]'],
    ['with a step that is none', 'pivot:[[["year"]],"hours","sum"]'],
    ['with a key that is no text', 'pivot:[[["year",2025]],"hours","sum"]'],
    ['with a column that is no text', 'pivot:[[],7,"sum"]'],
    ['with a total that is no text', 'pivot:[[],"hours",{}]'],
    ['with something more', 'pivot:[[],"hours","sum",1]'],
  ])('are not those %s', (_, id) => {
    expect(readPivotColumnId(id)).toBeNull();
  });
});
