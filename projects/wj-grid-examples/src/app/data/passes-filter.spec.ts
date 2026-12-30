import type { WjGridCombinedFilter, WjGridFilterCondition } from '@wojciechjablonski/grid-angular';

import { CITIES } from './orders';
import { passesCombinedFilter, passesFilter } from './passes-filter';

describe('passesFilter', () => {
  const citiesWhere = (
    conditions: readonly WjGridFilterCondition[],
    join?: 'and' | 'or',
  ): readonly string[] => CITIES.filter((city) => passesFilter(city, { conditions, join }));

  it.each<[WjGridFilterCondition, readonly string[]]>([
    [{ operator: 'contains', value: 'LY' }, ['Lyon']],
    [{ operator: 'notContains', value: 'or' }, ['Bergen', 'Lyon', 'Turin']],
    [{ operator: 'startsWith', value: 'p' }, ['Porto']],
    [{ operator: 'endsWith', value: 'n' }, ['Bergen', 'Lyon', 'Turin']],
    [{ operator: 'equals', value: 'turin' }, ['Turin']],
    [{ operator: 'notEquals', value: 'Turin' }, ['Bergen', 'Lyon', 'Porto']],
    [{ operator: 'blank' }, []],
    [{ operator: 'notBlank' }, CITIES],
  ])('answers %o', (condition, expected) => {
    expect(citiesWhere([condition])).toEqual(expected);
  });

  it.each<[WjGridFilterCondition, readonly number[]]>([
    [{ operator: 'equals', value: 10 }, [10]],
    [{ operator: 'notEquals', value: 10 }, [9, 11]],
    [{ operator: 'lessThan', value: 10 }, [9]],
    [{ operator: 'atMost', value: 10 }, [9, 10]],
    [{ operator: 'greaterThan', value: 10 }, [11]],
    [{ operator: 'atLeast', value: 10 }, [10, 11]],
    [{ operator: 'between', value: 11, to: 10 }, [10, 11]],
  ])('compares numbers as numbers: %o', (condition, expected) => {
    const passing = [9, 10, 11].filter((items) => passesFilter(items, { conditions: [condition] }));
    expect(passing).toEqual(expected);
  });

  it('takes the numbers chosen, which are written as text', () => {
    expect([9, 10, 11].filter((items) => passesFilter(items, { values: ['10', '11'] }))).toEqual([
      10, 11,
    ]);
  });

  it('compares days', () => {
    const days = ['2026-01-31', '2026-02-01', '2026-03-01'];
    const february = { operator: 'between', value: '2026-02-01', to: '2026-02-28' } as const;
    expect(days.filter((day) => passesFilter(day, { conditions: [february] }))).toEqual([
      '2026-02-01',
    ]);
  });

  it('wants every condition, or one with "or"', () => {
    const conditions: readonly WjGridFilterCondition[] = [
      { operator: 'endsWith', value: 'n' },
      { operator: 'startsWith', value: 'l' },
    ];
    expect(citiesWhere(conditions)).toEqual(['Lyon']);
    expect(citiesWhere(conditions, 'or')).toEqual(['Bergen', 'Lyon', 'Turin']);
  });

  it('wants a condition and one of the values, when the filter has both', () => {
    const conditions: readonly WjGridFilterCondition[] = [
      { operator: 'startsWith', value: 'l' },
      { operator: 'startsWith', value: 't' },
    ];
    const passing = (andValues: readonly string[]): readonly string[] =>
      CITIES.filter((city) => passesFilter(city, { conditions, join: 'or', andValues }));
    expect(passing(['Porto', 'Turin'])).toEqual(['Turin']);
    expect(passing([])).toEqual([]);
  });

  it('takes the values chosen, and all without a filter', () => {
    expect(CITIES.filter((city) => passesFilter(city, { values: ['Lyon'] }))).toEqual(['Lyon']);
    expect(CITIES.filter((city) => passesFilter(city, undefined))).toEqual(CITIES);
  });
});

describe('passesCombinedFilter', () => {
  const orders = [
    { city: 'Lyon', items: 5 },
    { city: 'Lyon', items: 50 },
    { city: 'Porto', items: 5 },
    { city: 'Turin', items: 50 },
  ];
  const found = (filter: WjGridCombinedFilter | null): readonly unknown[] =>
    orders.filter((order) => passesCombinedFilter(order, filter));

  const lyon = { columnId: 'city', values: ['Lyon'] };
  const many = { columnId: 'items', operator: 'atLeast', value: 10 } as const;
  const porto = { columnId: 'city', operator: 'equals', value: 'Porto' } as const;

  it('wants all of the items, or any', () => {
    expect(found({ join: 'and', items: [lyon, many] })).toEqual([orders[1]]);
    expect(found({ join: 'or', items: [lyon, many] })).toEqual([orders[0], orders[1], orders[3]]);
  });

  it('looks into the groups', () => {
    const lyonWithMany: WjGridCombinedFilter = { join: 'and', items: [lyon, many] };
    expect(found({ join: 'or', items: [porto, lyonWithMany] })).toEqual([orders[1], orders[2]]);
  });

  it('lets all pass without a filter', () => {
    expect(found(null)).toEqual(orders);
  });
});
