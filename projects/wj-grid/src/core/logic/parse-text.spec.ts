import { WJ_GRID_EN, WJ_GRID_IT } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { textReader } from './parse-text';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly x?: unknown;
}

const reader = (column: Partial<WjGridColumnBase<Row>>, locale = 'en', texts = WJ_GRID_EN.texts) =>
  textReader(
    resolveColumn<Row>({ id: 'x', header: 'X', field: 'x', ...column }, locale, texts),
    locale,
    texts,
  );

const parser = (...args: Parameters<typeof reader>) => {
  const { read } = reader(...args);
  return (text: string) => read(text, {});
};

describe('textReader (#277, D4)', () => {
  it.each([
    ['en', '1,234.5', 1234.5],
    ['en', ' -7 ', -7],
    ['en', '\u22127', -7],
    ['en', '1234', 1234],
    ['en', '.5', 0.5],
    ['en', '1,234,567', 1234567],
    ['it', '1.234,5', 1234.5],
    ['it', '1,5', 1.5],
    ['fr', '1 234,5', 1234.5],
    ['fr', '1\u202f234,5', 1234.5],
    ['es', '1.234,5', 1234.5],
    ['de-CH', '1’234.5', 1234.5],
    ['de-CH', "1'234.5", 1234.5],
    ['en-IN', '12,34,567', 1234567],
    ['ar-EG', '١٬٢٣٤٫٥', 1234.5],
  ])('reads a number of %s: %s', (locale, text, value) => {
    expect(parser({ type: 'number' }, locale)(text)).toBe(value);
  });

  it.each([
    ['it', '1.5'],
    ['it', '12.34'],
    ['en', '1,5'],
    ['en', '1,2345'],
    ['en', '1.2.3'],
    ['en', '5h'],
    ['en', '1e3'],
    ['en', '0x10'],
    ['en', '-'],
    ['en', '.'],
    ['en', '9'.repeat(400)],
    ['en', '12345678901234567'],
  ])('refuses in %s: %s', (locale, text) => {
    expect(parser({ type: 'number' }, locale)(text)).toBeUndefined();
  });

  it.each(['en', 'it', 'fr', 'de-CH', 'en-IN', 'ar-EG', 'es', 'pl'])(
    'reads back what the grid shows in %s',
    (locale) => {
      const { format } = new Intl.NumberFormat(locale);
      for (const value of [0, 5, 1234, -1234567.25, 98765.125]) {
        expect(parser({ type: 'number' }, locale)(format(value))).toBe(value);
      }
    },
  );

  it('reads the words for yes and no in any case', () => {
    const parse = parser({ type: 'boolean' }, 'it', WJ_GRID_IT.texts);
    expect(['sì', 'SÌ', 'No', 'TRUE', 'false', 'yes'].map(parse)).toEqual([
      true,
      true,
      false,
      true,
      false,
      undefined,
    ]);
  });

  it('gives null for an empty number or boolean, and text as it is', () => {
    expect(parser({ type: 'number' })(' ')).toBeNull();
    expect(parser({ type: 'boolean' })('')).toBeNull();
    expect(parser({})('')).toBe('');
    expect(parser({})(' a ')).toBe(' a ');
  });

  it('reads nothing for a date or a formatted column without parse', () => {
    expect(parser({ type: 'date' })('2026-12-24')).toBeUndefined();
    expect(parser({ type: 'number', format: () => '€ 1' })('1')).toBeUndefined();
  });

  it('uses the parse of the column first', () => {
    expect(parser({ type: 'date', parse: (text) => text.length })('abc')).toBe(3);
  });

  it('keeps a text off a cell without type that holds something else', () => {
    const { read } = reader({});
    expect(['a', '', null, undefined].map((x) => read('b', { x }))).toEqual(['b', 'b', 'b', 'b']);
    expect([8, { id: 1 }].map((x) => read('12', { x }))).toEqual([undefined, undefined]);
  });

  it('keeps a number off a bigint', () => {
    expect(reader({ type: 'number' }).read('5', { x: 4n })).toBeUndefined();
  });

  it('reads line breaks as the web writes them', () => {
    expect(parser({})('a\r\nb\rc')).toBe('a\nb\nc');
  });

  it('knows the text a cell shows, whatever its line breaks', () => {
    expect(reader({}).isShown('a\r\nb', { x: 'a\nb' })).toBe(true);
    expect(reader({}).isShown('a', { x: 'b' })).toBe(false);
    expect(reader({}).isShown('', {})).toBe(true);
  });

  it('knows a rounded number without its groups', () => {
    const { isShown } = reader({ type: 'number' });
    expect(isShown('1234.568', { x: 1234.5678 })).toBe(true);
    expect(isShown('1234.57', { x: 1234.5678 })).toBe(false);
    expect(isShown('abc', { x: 'def' })).toBe(false);
    expect(reader({ type: 'number', format: () => '1,234' }).isShown('1234', { x: 1 })).toBe(false);
  });
});

describe('textReader of a column with options (#779)', () => {
  const options = [
    { value: 'Lead', label: 'Team lead' },
    { value: 'Operator', label: 'Operator' },
  ];

  it('takes a text that is one of the options, and no other', () => {
    const read = parser({ editor: { options } });

    expect(read('Operator')).toBe('Operator');
    expect(read('abc')).toBeUndefined();
    expect(read('')).toBeUndefined();
  });

  it('takes a number that is one of the options, and no other', () => {
    const levels = [1, 2].map((value) => ({ value, label: `Level ${value}` }));
    const read = parser({ type: 'number', editor: { options: levels } });

    expect(read('2')).toBe(2);
    expect(read('3')).toBeUndefined();
    expect(read('')).toBeUndefined();
  });

  it('takes an empty text where an option has that value', () => {
    const none = { value: null, label: 'None' };

    expect(parser({ type: 'number', editor: { options: [none] } })('')).toBeNull();
    expect(parser({ editor: { options: [{ value: '', label: 'None' }] } })('')).toBe('');
  });

  it('takes no text when a function gives the options, but knows the one shown (#786)', () => {
    const load = vi.fn(() => Promise.resolve(options));
    const { read, isShown } = reader({ editor: { options: load } });

    expect(read('Operator', { x: 'Lead' })).toBeUndefined();
    expect(isShown('Lead', { x: 'Lead' })).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });

  it('takes any text where the editor is not a list', () => {
    expect(parser({ editor: 'largeText' })('abc')).toBe('abc');
    expect(parser({ editor: {} })('abc')).toBe('abc');
    expect(parser({ editor: () => 'a control' })('abc')).toBe('abc');
  });

  it('leaves it to `parse` when the column has it', () => {
    const parse = (text: string) => text.toUpperCase();

    expect(parser({ editor: { options }, parse })('abc')).toBe('ABC');
  });
});
