import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import { type FieldEditor, cellEditor, takesTyping } from './cell-editor';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly x: unknown;
}

function editor(
  column: Partial<WjGridColumnBase<Row>>,
  x: unknown,
  locale = 'en',
): FieldEditor | null {
  const declared = { id: 'x', header: 'X', field: 'x' as const, editable: true, ...column };
  const resolved = resolveColumn<Row>(declared, locale, WJ_GRID_EN.texts);
  return cellEditor(resolved, { x }, locale) as FieldEditor | null;
}

describe('cellEditor (#279, D3)', () => {
  it.each<[string, Partial<WjGridColumnBase<Row>>, unknown, string, string, unknown]>([
    ['a text', {}, 'a', 'a', 'b', 'b'],
    ['no text', {}, null, '', 'b', 'b'],
    ['a large text', { editor: 'largeText' }, 'a\r\nb', 'a\nb', 'c\nd', 'c\nd'],
    ['a number', { type: 'number' }, 1234.1234, '1234.1234', '1,000.5', 1000.5],
    ['a number shown shorter', { type: 'number', format: () => '1 h' }, 1.25, '1.25', '2', 2],
    ['no number', { type: 'number' }, 5, '5', '', null],
    ['no words', { type: 'number' }, 5, '5', 'x', undefined],
    ['a day', { type: 'date' }, '2026-12-24', '2026-12-24', '2027-01-02', '2027-01-02'],
    ['no day', { type: 'date' }, '2026-12-24', '2026-12-24', '', null],
    ['yes', { type: 'boolean' }, true, 'true', 'false', false],
    ['neither', { type: 'boolean' }, null, '', 'false', false],
    ['half a year', { type: 'date' }, null, '', '0020-12-24', undefined],
  ])('edits %s', (_, column, value, start, typed, read) => {
    const field = editor(column, value)!;
    expect(field.start).toBe(start);
    expect(field.read(typed)).toEqual(read);
  });

  it('writes and reads numbers as the locale does', () => {
    const field = editor({ type: 'number' }, 1234.5, 'it')!;
    expect(field.start).toBe('1234,5');
    expect(field.read('1.234,5')).toBe(1234.5);
    expect(field.read('1.5')).toBeUndefined();
  });

  it('keeps the time of day of a date', () => {
    const field = editor({ type: 'date' }, new Date(2026, 11, 31, 9, 30))!;
    expect(field.start).toBe('2026-12-31');
    expect(field.read('2027-02-28')).toEqual(new Date(2027, 1, 28, 9, 30));
    expect(field.read('')).toBeNull();
    expect(editor({ type: 'date' }, new Date(NaN))!.start).toBe('');
  });

  it.each(['2026-02-31', '2026-13-01', '0000-00-00', '0000-01-01', new Date('0000-06-01')])(
    'starts empty on %s, which a date field cannot show (#742)',
    (day) => {
      const field = editor({ type: 'date' }, day)!;
      expect(field.start).toBe('');
      expect(field.read('2026-02-28')).not.toBeNull();
    },
  );

  it('starts with the line breaks a text area has, with `parse` too', () => {
    const field = editor({ editor: 'largeText', parse: (text) => text }, 'a\r\nb')!;
    expect(field.start).toBe('a\nb');
    expect(field.read('')).toBe('');
  });

  it.each([
    ['an object', { createEmbeddedView: () => null }],
    ['a function', () => null],
  ])('gives the control of the app, as %s', (_, template) => {
    const column = { id: 'x', header: 'X', field: 'x', editable: true, editor: template } as const;
    const resolved = resolveColumn<Row>(column, 'en', WJ_GRID_EN.texts);

    expect(cellEditor(resolved, { x: 1 }, 'en')).toEqual({ kind: 'template', template });
  });

  it('finds the option of the value', () => {
    const options = [
      { value: null, label: 'None' },
      { value: 'a', label: 'A' },
    ];
    const field = editor({ editor: { options } }, 'a')!;
    expect(field.start).toBe('1');
    expect(field.read('0')).toBeNull();
    expect(editor({ editor: { options } }, 'gone')!.start).toBe('-1');
  });

  it('is a list to search when the column says so, also for a value no option has', () => {
    const options = [{ value: 'a', label: 'A' }];
    const search = { kind: 'search', options };
    expect(editor({ editor: { options, searchable: true } }, 'a')).toEqual(search);
    expect(editor({ editor: { options, searchable: true } }, 'gone')).toEqual(search);
    expect(editor({ editor: { options, searchable: false } }, 'a')!.kind).toBe('options');
    expect(takesTyping('search')).toBe(true);
    expect(takesTyping('options')).toBe(false);
  });

  it('is a list to search when a function gives the options (#786)', () => {
    const options = () => Promise.resolve([]);
    expect(editor({ editor: { options } }, 'a')).toEqual({ kind: 'search', options });
  });

  it('starts with the text shown and reads with `parse`', () => {
    const parse = (text: string): unknown => (text === '' ? null : Number.parseFloat(text));
    const field = editor({ type: 'number', format: (v) => `${v} h`, parse }, 7)!;
    expect(field.start).toBe('7 h');
    expect(field.read('8 h')).toBe(8);
    expect(field.read('')).toBeNull();
    expect(editor({ type: 'date', parse: (text) => `day ${text}` }, null)!.read('2026-01-01')).toBe(
      'day 2026-01-01',
    );
  });

  it.each<[string, Partial<WjGridColumnBase<Row>>, unknown]>([
    ['cells that are not editable', { editable: false }, 'a'],
    ['a number in a column without type', {}, 5],
    ['an object', {}, {}],
    ['several lines in one', {}, 'a\nb'],
    ['a bigint', { type: 'number' }, 5n],
    ['a text among numbers', { type: 'number' }, '5'],
    ['a letter among booleans', { type: 'boolean', parse: () => true }, 'Y'],
    ['several lines with `parse`', { parse: (text) => text }, 'a\nb'],
    ['a time in a text', { type: 'date' }, '2026-12-24T10:00:00Z'],
  ])('has none for %s', (_, column, value) => {
    expect(editor(column, value)).toBeNull();
  });
});
