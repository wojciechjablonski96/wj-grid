import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import { cellName, errorOf, refusalOf } from './cell-validation';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly name: string | null;
  readonly hours: number;
}

const resolve = (column: Partial<WjGridColumnBase<Row>>) =>
  resolveColumn<Row>(
    { id: 'hours', header: 'Hours', field: 'hours', ...column },
    'en',
    WJ_GRID_EN.texts,
  );
const ROW: Row = { name: 'Ada', hours: 30 };

describe('cell validation (#280)', () => {
  it('asks the column about a new value and its row', () => {
    const validate = vi.fn((hours: unknown) => (Number(hours) > 24 ? 'At most 24' : null));
    const column = resolve({ validate });
    expect(refusalOf(column, 25, ROW)).toBe('At most 24');
    expect(validate).toHaveBeenCalledWith(25, ROW);
    expect(refusalOf(column, 24, ROW)).toBeNull();
  });

  it('takes an empty message, or none, as nothing wrong', () => {
    expect(refusalOf(resolve({ validate: () => '' }), 1, ROW)).toBeNull();
    expect(refusalOf(resolve({}), 1, ROW)).toBeNull();
    expect(errorOf(resolve({ cellError: () => '' }), ROW)).toBeNull();
    expect(errorOf(resolve({}), ROW)).toBeNull();
    expect(errorOf(resolve({ cellError: (row) => `${row.hours}?` }), ROW)).toBe('30?');
  });

  it('names a cell by its header and the text of its row', () => {
    const name = resolve({ id: 'name', header: 'Name', field: 'name', rowHeader: true });
    const hours = resolve({});
    expect(cellName([name, hours], hours, ROW)).toBe('Hours, Ada');
    expect(cellName([name, hours], name, ROW)).toBe('Name');
    expect(cellName([name, hours], hours, { ...ROW, name: null })).toBe('Hours');
    expect(cellName([hours], hours, ROW)).toBe('Hours');
  });
});
