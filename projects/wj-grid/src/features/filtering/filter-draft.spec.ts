import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridFilterCondition } from '../../core/model/wj-grid-filter';
import {
  type ConditionDraft,
  type FilterDraft,
  draftOf,
  emptyRow,
  endsOf,
  isSameDraft,
  operatorsOf,
  readDraft,
} from './filter-draft';

const fold = (text: string): string => text.trim().toLowerCase();

function row(change: Partial<ConditionDraft>, type: WjGridColumnType = 'text'): ConditionDraft {
  return { ...emptyRow(0, type), ...change };
}

function text(value: string, isBad = false): ConditionDraft['value'] {
  return { text: value, isBad };
}

function read(rows: readonly ConditionDraft[], type: WjGridColumnType, join: 'and' | 'or' = 'and') {
  return readDraft({ rows, join }, type, fold);
}

describe('filter draft (#273, D8)', () => {
  it.each<[WjGridColumnType, WjGridFilterCondition]>([
    ['text', { operator: 'contains', value: 'ann' }],
    ['number', { operator: 'atMost', value: -2.5 }],
    ['number', { operator: 'equals', value: 0 }],
    ['number', { operator: 'between', value: 20, to: 16 }],
    ['date', { operator: 'lessThan', value: '2026-01-02' }],
    ['date', { operator: 'between', value: '2026-01-02', to: '2026-06-30' }],
    ['boolean', { operator: 'notBlank' }],
  ])('gives back a %s condition as it was: %j', (type, condition) => {
    const filter = { conditions: [condition] };
    expect(readDraft(draftOf(filter, type), type, fold)).toEqual({ filter });
  });

  it('keeps more than two conditions, and how they combine', () => {
    const conditions: WjGridFilterCondition[] = ['a', 'b', 'c'].map((value) => ({
      operator: 'contains',
      value,
    }));
    const filter = { conditions, join: 'or' as const };
    expect(readDraft(draftOf(filter, 'text'), 'text', fold)).toEqual({ filter });
  });

  it('starts with one empty row for no filter and for a set, which asks nothing', () => {
    for (const filter of [null, { values: ['a'] }]) {
      const draft = draftOf(filter, 'text');
      expect(draft).toEqual({ rows: [emptyRow(0, 'text')], join: 'and' });
      expect(readDraft(draft, 'text', fold)).toEqual({ filter: null });
    }
  });

  it('starts a boolean column with an operator that asks nothing', () => {
    expect(operatorsOf('boolean')).toEqual(['', 'blank', 'notBlank']);
    expect(read([emptyRow(0, 'boolean')], 'boolean')).toEqual({ filter: null });
  });

  it('leaves out the rows with nothing entered, and the join with them', () => {
    const rows = [row({ value: text('a') }), { ...emptyRow(1, 'text') }];
    expect(read(rows, 'text', 'or')).toEqual({
      filter: { conditions: [{ operator: 'contains', value: 'a' }] },
    });
  });

  it.each<[string, WjGridColumnType, Partial<ConditionDraft>, object]>([
    [
      'half a range',
      'number',
      { operator: 'between', value: text('1') },
      { end: 'to', kind: 'missing' },
    ],
    [
      'the other half',
      'date',
      { operator: 'between', to: text('2026-01-02') },
      { end: 'value', kind: 'missing' },
    ],
    [
      'an unreadable number',
      'number',
      { value: text('', true) },
      { end: 'value', kind: 'invalid' },
    ],
    ['a number too large', 'number', { value: text('1e999') }, { end: 'value', kind: 'invalid' }],
    [
      'a year of five digits',
      'date',
      { value: text('12026-01-01') },
      { end: 'value', kind: 'invalid' },
    ],
    ['only spaces', 'text', { value: text('  ') }, { end: 'value', kind: 'missing' }],
  ])('names the field to correct: %s', (_, type, change, problem) => {
    expect(read([{ ...row(change, type), key: 7 }], type)).toEqual({
      problem: { key: 7, ...problem },
    });
  });

  it('knows the fields of each operator', () => {
    expect(endsOf('between')).toEqual(['value', 'to']);
    expect(endsOf('contains')).toEqual(['value']);
    expect(endsOf('blank')).toEqual([]);
    expect(endsOf('')).toEqual([]);
  });

  it('is the same draft only with the same rows, texts and join', () => {
    const draft: FilterDraft = { rows: [row({ value: text('a') })], join: 'and' };
    expect(isSameDraft(draft, { rows: [row({ value: text('a') })], join: 'and' })).toBe(true);
    expect(isSameDraft(draft, { ...draft, join: 'or' })).toBe(false);
    expect(isSameDraft(draft, { ...draft, rows: [row({ value: text('b') })] })).toBe(false);
  });
});
