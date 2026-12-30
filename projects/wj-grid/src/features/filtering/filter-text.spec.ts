import { WJ_GRID_EN, WJ_GRID_IT, type WjGridTextSet } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter, WjGridFilterCondition } from '../../core/model/wj-grid-filter';
import { filterText, keyFormat } from './filter-text';

function words(
  filter: WjGridColumnFilter,
  type: WjGridColumnType = 'text',
  { locale, texts }: WjGridTextSet = WJ_GRID_EN,
): string {
  return filterText(filter, type, locale, texts);
}

function one(condition: WjGridFilterCondition): WjGridColumnFilter {
  return { conditions: [condition] };
}

describe('filterText (#273, D3)', () => {
  it.each<[WjGridColumnType, WjGridFilterCondition, string, string]>([
    ['text', { operator: 'contains', value: 'ann' }, 'contains “ann”', 'contiene «ann»'],
    ['text', { operator: 'notEquals', value: 'ann' }, 'is not “ann”', 'non è «ann»'],
    ['text', { operator: 'blank' }, 'is blank', 'è vuoto'],
    // Five digits: some browsers write 1234,5 in Italian, others 1.234,5.
    ['number', { operator: 'atLeast', value: 12345.6 }, 'at least 12,345.6', 'almeno 12.345,6'],
    ['number', { operator: 'between', value: 20, to: 16 }, 'from 16 to 20', 'da 16 a 20'],
    [
      'date',
      { operator: 'atLeast', value: '2026-01-02' },
      'on or after Jan 2, 2026',
      'a partire dal 2 gen 2026',
    ],
    [
      'date',
      { operator: 'between', value: '2026-01-02', to: '2026-06-30' },
      'from Jan 2, 2026 to Jun 30, 2026',
      'dal 2 gen 2026 al 30 giu 2026',
    ],
  ])('says a condition on a %s column: %j', (type, condition, en, it) => {
    expect(words(one(condition), type)).toBe(en);
    expect(words(one(condition), type, WJ_GRID_IT)).toBe(it);
  });

  it.each<[WjGridFilterCondition, string]>([
    [{ operator: 'lessThan', value: '2026-01-08' }, "prima dell'8 gen 2026"],
    [{ operator: 'greaterThan', value: '2026-01-11' }, "dopo l'11 gen 2026"],
    [{ operator: 'greaterThan', value: '2026-01-18' }, 'dopo il 18 gen 2026'],
    [{ operator: 'equals', value: '2026-01-01' }, "è l'1 gen 2026"],
    [
      { operator: 'between', value: '2026-01-01', to: '2026-01-08' },
      "dall'1 gen 2026 all'8 gen 2026",
    ],
  ])('writes the Italian article before a day: %j', (condition, it) => {
    expect(words(one(condition), 'date', WJ_GRID_IT)).toBe(it);
  });

  it('keeps every digit of a number, as it filters by them', () => {
    expect(words(one({ operator: 'equals', value: 0.00012345 }), 'number')).toBe('is 0.00012345');
  });

  it('joins conditions with "and", or with "or" when asked', () => {
    const conditions: WjGridFilterCondition[] = [
      { operator: 'startsWith', value: 'a' },
      { operator: 'blank' },
    ];
    expect(words({ conditions })).toBe('starts with “a” and is blank');
    expect(words({ conditions, join: 'or' })).toBe('starts with “a” or is blank');
    expect(words({ conditions, join: 'or' }, 'text', WJ_GRID_IT)).toBe('inizia con «a» o è vuoto');
  });

  it('tells a set by its size', () => {
    expect(words({ values: ['a', 'b', null] })).toBe('3 values');
    expect(words({ values: ['a'] })).toBe('1 value');
    expect(words({ values: [] })).toBe('no value chosen');
    expect(words({ values: ['a', 'b'] }, 'text', WJ_GRID_IT)).toBe('2 valori');
  });

  it('says conditions, then the set (#884, D9)', () => {
    const starts: WjGridFilterCondition = { operator: 'startsWith', value: 'A' };
    const both: WjGridColumnFilter = { conditions: [starts], andValues: ['Ada', 'Anna'] };
    expect(words(both)).toBe('starts with “A”, and 2 values');
    expect(words(both, 'text', WJ_GRID_IT)).toBe('inizia con «A», e 2 valori');

    const either: WjGridColumnFilter = {
      conditions: [starts, { operator: 'blank' }],
      join: 'or',
      andValues: [],
    };
    expect(words(either)).toBe('starts with “A” or is blank, and no value chosen');
    expect(words(either, 'text', WJ_GRID_IT)).toBe(
      'inizia con «A» o è vuoto, e nessun valore scelto',
    );
  });

  it('names the values of a boolean column', () => {
    expect(words({ values: ['true'] }, 'boolean')).toBe('Yes');
    expect(words({ values: ['false', null] }, 'boolean')).toBe('No or is blank');
    expect(words({ values: ['maybe'] }, 'boolean')).toBe('1 value');
    expect(words({ values: [] }, 'boolean')).toBe('no value chosen');
  });
});

describe('The texts of the values (#273, D11)', () => {
  it('writes a key no row has as the column would', () => {
    const { texts } = WJ_GRID_IT;
    expect(keyFormat('boolean', 'it', texts)('true')).toBe('Sì');
    expect(keyFormat('boolean', 'it', texts)('maybe')).toBe('maybe');
    expect(keyFormat('date', 'it', texts)('2026-01-02')).toBe('2 gen 2026');
    expect(keyFormat('number', 'it', texts)('10')).toBe('10');
  });

  it('counts the values found and shown in both languages', () => {
    const { texts: en } = WJ_GRID_EN;
    const { texts: it } = WJ_GRID_IT;
    expect([0, 1, 2].map(en.filterValuesFound)).toEqual([
      'No value found',
      '1 value found',
      '2 values found',
    ]);
    expect([0, 1, 2].map(it.filterValuesFound)).toEqual([
      'Nessun valore trovato',
      '1 valore trovato',
      '2 valori trovati',
    ]);
    expect(en.filterValuesShown(200, 43120)).toBe('200 of 43,120 values: search to see the others');
    expect(it.filterValuesShown(200, 43120)).toBe(
      '200 di 43.120 valori: cerca per vedere gli altri',
    );
  });
});
