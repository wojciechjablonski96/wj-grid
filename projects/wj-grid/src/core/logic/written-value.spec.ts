import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import { resolveColumn } from './resolve-column';
import { writtenKind, writtenValue } from './written-value';

/* A text without `=` in the field of formulas (#887, D15). */

interface Row {
  readonly value: unknown;
}

type Extra = Partial<WjGridColumnBase<Row>>;

function read(text: string, extra: Extra, value: unknown = '=1'): unknown {
  const source = { id: 'value', header: 'Value', field: 'value', formulas: true, ...extra };
  const column = resolveColumn(source as WjGridColumnBase<Row>, 'en', WJ_GRID_EN.texts);
  return writtenValue(column, { value }, text, WJ_GRID_EN);
}

describe('writtenValue', () => {
  it('reads by the type of the column, whatever its format', () => {
    expect(read('1,234.5', { type: 'number', format: () => '€' })).toBe(1234.5);
    expect(read('abc', { type: 'number' })).toBeUndefined();
    expect(read('note', {})).toBe('note');
    expect(read('note', { editor: 'largeText' })).toBe('note');
  });

  it('asks `parse` first', () => {
    const parse = (text: string) => text.length;
    expect(read('abc', { parse })).toBe(3);
    expect(read('abc', { type: 'number', parse })).toBe(3);
    expect(read('', { parse })).toBe(0);
  });

  it('empties the cell as Delete does', () => {
    expect(read('', {})).toBe('');
    for (const type of ['number', 'date', 'boolean'] as const) {
      expect(read('', { type })).toBeNull();
    }
    expect(read('', { editor: { options: [] } })).toBeNull();
  });

  it('reads a day that exists, as the cell has days', () => {
    expect(read('2026-12-31', { type: 'date' })).toBe('2026-12-31');
    const time = new Date(2026, 0, 2, 8, 30);
    expect(read('2026-12-31', { type: 'date' }, time)).toEqual(new Date(2026, 11, 31, 8, 30));
    for (const text of ['2026-02-31', '31/12/2026', '0026-01-01', 'today']) {
      expect(read(text, { type: 'date' })).toBeUndefined();
    }
    const parse = (text: string) => `day ${text}`;
    expect(read('2026-12-31', { type: 'date', parse })).toBe('day 2026-12-31');
    expect(read('soon', { type: 'date', parse })).toBeUndefined();
  });

  it('reads yes and no by their words', () => {
    const boolean: Extra = { type: 'boolean', format: () => '✓' };
    expect(['Yes', 'no', 'true', 'maybe'].map((text) => read(text, boolean))).toEqual([
      true,
      false,
      true,
      undefined,
    ]);
  });

  it('takes only an option, as a paste', () => {
    const options = [{ value: 1, label: 'One' }];
    const extra: Extra = { type: 'number', editor: { options } };
    expect(read('1', extra)).toBe(1);
    expect(read('2', extra)).toBeUndefined();
    expect(read('1', { type: 'number', editor: { options: async () => options } })).toBe(undefined);
  });

  it('goes by the type under a control of the app', () => {
    const column = { id: 'a', header: 'A', type: 'number', editor: {} } as WjGridColumnBase<Row>;
    expect(writtenKind(column)).toBe('number');
    expect(writtenKind({ ...column, type: undefined })).toBe('text');
    expect(read('7', { type: 'number', editor: {} as never })).toBe(7);
  });
});
