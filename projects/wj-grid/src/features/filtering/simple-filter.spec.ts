import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';
import { isYearUnfinished, readSimple, simpleTextOf } from './simple-filter';

const fold = (text: string): string => text.toLowerCase();

function read(text: string, type: WjGridColumnType, isBad = false) {
  return readSimple({ text, isBad }, type, fold);
}

describe('simple filters (#273, D12)', () => {
  it.each<[WjGridColumnType, string, WjGridColumnFilter]>([
    ['text', 'ann ', { conditions: [{ operator: 'contains', value: 'ann ' }] }],
    ['number', '12.5', { conditions: [{ operator: 'equals', value: 12.5 }] }],
    ['date', '2026-01-02', { conditions: [{ operator: 'equals', value: '2026-01-02' }] }],
    ['boolean', 'true', { values: ['true'] }],
    ['boolean', 'blank', { values: [null] }],
  ])('writes and shows the filter of a %s field: %s', (type, text, filter) => {
    expect(read(text, type)).toEqual({ filter });
    expect(simpleTextOf(filter, type)).toBe(text);
  });

  it('is no filter when empty, and shows none as empty', () => {
    for (const type of ['text', 'number', 'date', 'boolean'] as const) {
      expect(read('', type)).toEqual({ filter: null });
      expect(simpleTextOf(null, type)).toBe('');
    }
  });

  it('tells a value that cannot be read', () => {
    expect(read('', 'number', true).problem?.kind).toBe('invalid');
    expect(read('12026-01-02', 'date').problem?.kind).toBe('invalid');
  });

  it.each<[WjGridColumnType, WjGridColumnFilter]>([
    ['text', { conditions: [{ operator: 'startsWith', value: 'a' }] }],
    ['text', { values: ['a'] }],
    ['number', { conditions: [{ operator: 'blank' }] }],
    [
      'number',
      {
        conditions: [
          { operator: 'equals', value: 1 },
          { operator: 'equals', value: 2 },
        ],
        join: 'or',
      },
    ],
    ['boolean', { values: ['true', 'false'] }],
    ['boolean', { values: ['maybe'] }],
    ['boolean', { values: [] }],
    ['boolean', { conditions: [{ operator: 'blank' }] }],
    ['text', { conditions: [{ operator: 'contains', value: 'a' }], andValues: ['a'] }],
    ['boolean', { conditions: [{ operator: 'notBlank' }], andValues: ['true'] }],
  ])('leaves to the dialog what a %s control cannot show: %j', (type, filter) => {
    expect(simpleTextOf(filter, type)).toBeNull();
  });

  it('takes 0202 as a year on the way to another', () => {
    expect(isYearUnfinished('0202-01-02')).toBe(true);
    expect(isYearUnfinished('2026-01-02')).toBe(false);
    expect(isYearUnfinished('')).toBe(false);
  });
});
