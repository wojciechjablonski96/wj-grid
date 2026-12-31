import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import { isSameFilter } from './same-filter';

const ANN = { operator: 'contains', value: 'ann' } as const;
const BOB = { operator: 'contains', value: 'bob' } as const;

describe('isSameFilter', () => {
  it.each<[string, WjGridColumnFilter | null, WjGridColumnFilter | null, boolean]>([
    ['no filter twice', null, null, true],
    ['a filter and none', { conditions: [ANN] }, null, false],
    [
      'no join and "and"',
      { conditions: [ANN, BOB] },
      { conditions: [ANN, BOB], join: 'and' },
      true,
    ],
    ['"or" and "and"', { conditions: [ANN, BOB], join: 'or' }, { conditions: [ANN, BOB] }, false],
    ['a join of one condition', { conditions: [ANN], join: 'or' }, { conditions: [ANN] }, true],
    [
      'a set beside conditions',
      { conditions: [ANN], andValues: ['a'] },
      { conditions: [ANN] },
      false,
    ],
    ['the same set', { values: ['a', null] }, { values: ['a', null] }, true],
    [
      'another value',
      { conditions: [{ operator: 'atMost', value: 5 }] },
      { conditions: [{ operator: 'atMost', value: 6 }] },
      false,
    ],
    [
      'another end',
      { conditions: [{ operator: 'between', value: 5, to: 6 }] },
      { conditions: [{ operator: 'between', value: 5, to: 7 }] },
      false,
    ],
    [
      'another operator',
      { conditions: [{ operator: 'atMost', value: 5 }] },
      { conditions: [{ operator: 'atLeast', value: 5 }] },
      false,
    ],
    [
      'another set beside conditions',
      { conditions: [ANN], andValues: ['a'] },
      { conditions: [ANN], andValues: ['b'] },
      false,
    ],
    ['another set', { values: ['a'] }, { values: ['b'] }, false],
  ])('compares %s', (_, a, b, expected) => {
    expect(isSameFilter(a, b)).toBe(expected);
  });
});
