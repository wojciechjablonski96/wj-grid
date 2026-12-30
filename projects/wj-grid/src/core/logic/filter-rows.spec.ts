import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { WjGridColumnFilter, WjGridFilterCondition } from '../model/wj-grid-filter';
import {
  type FilterColumn,
  conditionFit,
  effectiveFilter,
  filterRows,
  filterTest,
} from './filter-rows';
import { textFold } from './text-fold';

/* What each operator matches on each type, with blank values (#272, D3 to D7). */

interface Row {
  v: unknown;
}

type Column = Partial<WjGridColumnBase<Row>>;

function target(column: Column): FilterColumn<Row> {
  return {
    column: { id: 'v', header: 'V', ...column },
    value: (row) => row.v,
    text: (row) => (column.format ? column.format(row.v, row) : String(row.v ?? '')),
    fold: textFold('en'),
  };
}

function matching(column: Column, filter: WjGridColumnFilter, values: unknown[]): unknown[] {
  const effective = effectiveFilter(filter, column.type ?? 'text', textFold('en'));
  const test = effective && filterTest(effective, target(column));
  const rows = values.map((v) => ({ v }));
  return filterRows(rows, test ? [test] : []).map((row) => row.v);
}

function where(column: Column, condition: unknown, values: unknown[]): unknown[] {
  return matching(column, { conditions: [condition as WjGridFilterCondition] }, values);
}

describe('filterRows', () => {
  it('gives the same list without tests, and else the rows that pass them all, in order', () => {
    const rows = [1, 2, 3, 4, 5, 6];
    expect(filterRows(rows, [])).toBe(rows);
    expect(filterRows(rows, [(n) => n > 1, (n) => n % 2 === 0])).toEqual([2, 4, 6]);
  });
});

describe('filterTest', () => {
  describe('text', () => {
    const cities = ['Città Alta', 'Alta', 'citta', '', null, undefined];

    it.each([
      ['contains', 'CITTA', ['Città Alta', 'citta']],
      ['notContains', 'citta', ['Alta', '', null, undefined]],
      ['startsWith', 'al', ['Alta']],
      ['endsWith', 'álta', ['Città Alta', 'Alta']],
      ['equals', 'CITTÀ', ['citta']],
      ['notEquals', 'citta', ['Città Alta', 'Alta', '', null, undefined]],
    ])('%s "%s", whatever the case and accents', (operator, value, expected) => {
      expect(where({}, { operator, value }, cities)).toEqual(expected);
    });

    it('reads the text shown, not the value', () => {
      const role = { format: (value: unknown) => (value === 'N' ? 'Nurse' : 'Lead') };
      expect(where(role, { operator: 'contains', value: 'nur' }, ['N', 'L'])).toEqual(['N']);
    });
  });

  describe('number', () => {
    const numbers = [1, 2, 3n, 4, NaN, null, '2'];

    it.each([
      ['equals', 3, [3n]],
      ['notEquals', 2, [1, 3n, 4, NaN, null, '2']],
      ['lessThan', 2, [1]],
      ['atMost', 2, [1, 2]],
      ['greaterThan', 3, [4]],
      ['atLeast', 3, [3n, 4]],
    ])('%s %d', (operator, value, expected) => {
      expect(where({ type: 'number' }, { operator, value }, numbers)).toEqual(expected);
    });

    it('takes both ends of between, in either order', () => {
      const number: Column = { type: 'number' };
      expect(where(number, { operator: 'between', value: 2, to: 3 }, numbers)).toEqual([2, 3n]);
      expect(where(number, { operator: 'between', value: 3, to: 2 }, numbers)).toEqual([2, 3n]);
    });

    it('finds zero, which is not blank', () => {
      expect(where({ type: 'number' }, { operator: 'atMost', value: 0 }, [0, 1])).toEqual([0]);
      expect(where({ type: 'number' }, { operator: 'blank' }, [0, null])).toEqual([null]);
    });
  });

  describe('date', () => {
    const afternoon = new Date(2026, 2, 5, 14, 30);
    const night = new Date(2026, 2, 5, 23, 59, 59).getTime();
    const days = ['2026-03-04', afternoon, night, '2026-03-06', 'soon', null];

    it.each([
      ['equals', '2026-03-05', [afternoon, night]],
      ['notEquals', '2026-03-05', ['2026-03-04', '2026-03-06', 'soon', null]],
      ['lessThan', '2026-03-05', ['2026-03-04']],
      ['atMost', '2026-03-05', ['2026-03-04', afternoon, night]],
      ['greaterThan', '2026-03-05', ['2026-03-06']],
      ['atLeast', '2026-03-05', [afternoon, night, '2026-03-06']],
    ])('%s %s compares the local day', (operator, value, expected) => {
      expect(where({ type: 'date' }, { operator, value }, days)).toEqual(expected);
    });

    it('leaves out a year that does not order as a text', () => {
      const far = new Date(10000, 0, 1);
      expect(where({ type: 'date' }, { operator: 'lessThan', value: '2026-01-01' }, [far])).toEqual(
        [],
      );
    });

    it('takes whole days across the changes of the clock', () => {
      const change = [new Date(2026, 2, 29, 0, 30), new Date(2026, 2, 29, 23, 30)];
      const condition = { operator: 'between', value: '2026-03-29', to: '2026-03-29' };
      expect(where({ type: 'date' }, condition, change)).toEqual(change);
    });
  });

  describe('blank', () => {
    it('is null, undefined or an empty text, whatever the type', () => {
      const values = [null, undefined, '', 0, false, NaN, { code: 'A' }];
      for (const type of ['text', 'number', 'date', 'boolean'] as const) {
        expect(where({ type }, { operator: 'blank' }, values)).toEqual([null, undefined, '']);
        expect(where({ type }, { operator: 'notBlank' }, values)).toEqual(values.slice(3));
      }
    });
  });

  describe('several conditions', () => {
    const conditions: WjGridFilterCondition[] = [
      { operator: 'atLeast', value: 3 },
      { operator: 'equals', value: 1 },
    ];

    it('all match by default, one is enough with or', () => {
      const number: Column = { type: 'number' };
      expect(matching(number, { conditions }, [1, 2, 3])).toEqual([]);
      expect(matching(number, { conditions, join: 'or' }, [1, 2, 3])).toEqual([1, 3]);
    });

    it('ignores the ones that cannot be applied, also with or', () => {
      const half = [conditions[0], { operator: 'equals', value: '' }] as WjGridFilterCondition[];
      expect(matching({ type: 'number' }, { conditions: half, join: 'or' }, [1, 3])).toEqual([3]);
    });

    it('has no effect when none can be applied', () => {
      const fold = textFold('en');
      expect(effectiveFilter({ conditions: [] }, 'text', fold)).toBeNull();
      const wrong: WjGridColumnFilter = { conditions: [{ operator: 'contains', value: 'a' }] };
      expect(effectiveFilter(wrong, 'number', fold)).toBeNull();
    });
  });

  describe('a set of values', () => {
    it('keeps the rows with one of the keys, null for the blank ones', () => {
      expect(matching({}, { values: ['a', null] }, ['a', 'A', 'b', '', null])).toEqual([
        'a',
        '',
        null,
      ]);
      expect(matching({ type: 'boolean' }, { values: ['true'] }, [true, false, null])).toEqual([
        true,
      ]);
    });

    it('finds a value that is not of the type by its key', () => {
      expect(matching({ type: 'number' }, { values: ['NaN'] }, [NaN, 1, null])).toEqual([NaN]);
      expect(matching({ type: 'date' }, { values: ['soon'] }, ['soon', null])).toEqual(['soon']);
    });

    it('uses the valueKey of the column', () => {
      const lead = { code: 'LEAD' };
      const role: Column = { valueKey: (value) => (value as typeof lead).code };
      expect(matching(role, { values: ['LEAD'] }, [lead, { code: 'NURSE' }])).toEqual([lead]);
    });

    it('matches no row when it is empty', () => {
      expect(matching({}, { values: [] }, ['a', null])).toEqual([]);
    });
  });

  describe('conditions and a set of values (#884, D1 and D2)', () => {
    const startsWithA: WjGridFilterCondition = { operator: 'startsWith', value: 'a' };
    const names = ['ada', 'anna', 'bob', null];

    it('keeps the rows that pass both', () => {
      const both = { conditions: [startsWithA], andValues: ['ada', 'bob'] };
      expect(matching({}, both, names)).toEqual(['ada']);
    });

    it('requires the set also when one condition is enough', () => {
      const conditions: WjGridFilterCondition[] = [startsWithA, { operator: 'blank' }];
      const either: WjGridColumnFilter = {
        conditions,
        join: 'or',
        andValues: ['anna', 'bob', null],
      };
      expect(matching({}, either, names)).toEqual(['anna', null]);
    });

    it('matches no row with an empty set', () => {
      expect(matching({}, { conditions: [startsWithA], andValues: [] }, names)).toEqual([]);
    });

    it('leaves out only the conditions that cannot be applied', () => {
      const unfinished: WjGridFilterCondition = { operator: 'contains', value: '' };
      const filter = { conditions: [startsWithA, unfinished], andValues: ['ada'] };
      expect(effectiveFilter(filter, 'text', textFold('en'))).toEqual({
        conditions: [startsWithA],
        andValues: ['ada'],
      });
    });

    it('is a filter by values when no condition can be applied', () => {
      const fold = textFold('en');
      const andValues = ['1'];
      const wrong: WjGridColumnFilter = { conditions: [startsWithA], join: 'or', andValues };
      expect(effectiveFilter(wrong, 'number', fold)).toStrictEqual({ values: andValues });
      const none: WjGridColumnFilter = { conditions: [], andValues: [] };
      expect(effectiveFilter(none, 'text', fold)).toStrictEqual({ values: [] });
    });
  });
});

describe('conditionFit', () => {
  const fold = textFold('en');
  const fit = (type: 'text' | 'number' | 'date' | 'boolean', condition: unknown): string =>
    conditionFit(condition as WjGridFilterCondition, type, fold);

  it('is unfinished without something to compare with', () => {
    expect(fit('text', { operator: 'contains', value: '' })).toBe('unfinished');
    expect(fit('text', { operator: 'contains', value: '\u0301' })).toBe('unfinished');
    expect(fit('number', { operator: 'equals', value: NaN })).toBe('unfinished');
    expect(fit('number', { operator: 'equals', value: null })).toBe('unfinished');
    expect(fit('date', { operator: 'between', value: '2026-01-01', to: '' })).toBe('unfinished');
  });

  it('is wrong for another type', () => {
    expect(fit('text', { operator: 'lessThan', value: 'a' })).toBe('wrong');
    expect(fit('text', { operator: 'equals', value: 5 })).toBe('wrong');
    expect(fit('number', { operator: 'contains', value: 'a' })).toBe('wrong');
    expect(fit('number', { operator: 'equals', value: '5' })).toBe('wrong');
    expect(fit('number', { operator: 'equals', value: Infinity })).toBe('wrong');
    expect(fit('boolean', { operator: 'equals', value: 'true' })).toBe('wrong');
  });

  it('takes only a real day, without a time', () => {
    expect(fit('date', { operator: 'equals', value: '2026-02-28' })).toBe('fits');
    expect(fit('date', { operator: 'equals', value: '2026-02-30' })).toBe('wrong');
    expect(fit('date', { operator: 'equals', value: '2026-02-28T10:00' })).toBe('wrong');
    expect(fit('date', { operator: 'equals', value: 'May 2026' })).toBe('wrong');
  });
});
