import type { WjGridFilterCondition } from '@wojciechjablonski/grid-angular';

import { CITIES } from './orders';
import { passesFilter } from './passes-filter';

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

  it('wants every condition, or one with "or"', () => {
    const conditions: readonly WjGridFilterCondition[] = [
      { operator: 'endsWith', value: 'n' },
      { operator: 'startsWith', value: 'l' },
    ];
    expect(citiesWhere(conditions)).toEqual(['Lyon']);
    expect(citiesWhere(conditions, 'or')).toEqual(['Bergen', 'Lyon', 'Turin']);
  });

  it('takes the values chosen, and all without a filter', () => {
    expect(CITIES.filter((city) => passesFilter(city, { values: ['Lyon'] }))).toEqual(['Lyon']);
    expect(CITIES.filter((city) => passesFilter(city, undefined))).toEqual(CITIES);
  });
});
