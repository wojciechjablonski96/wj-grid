import type { DistinctValue } from '../../core/logic/distinct-values';
import { areSameKeys, choicesOf, initialKeys, valueFilterOf, withKeys } from './value-draft';

const CHOICES: readonly DistinctValue[] = [
  { key: 'l', text: 'Lead', count: 1 },
  { key: 'n', text: 'Nurse', count: 2 },
  { key: null, text: '', count: 3 },
];

describe('value draft (#273, D11)', () => {
  it('lists the values of the current set that no row has first, once, with no rows', () => {
    expect(choicesOf(CHOICES, { values: ['x', 'n', 'x'] }, (key) => `Gone ${key}`, 0)).toEqual([
      { key: 'x', text: 'Gone x', count: 0 },
      ...CHOICES,
    ]);
    expect(choicesOf(CHOICES, { conditions: [] }, String, 0)).toEqual(CHOICES);
  });

  it('starts from the current set, else with everything checked', () => {
    expect([...initialKeys(CHOICES, { values: ['n'] })]).toEqual(['n']);
    expect([...initialKeys(CHOICES, null)]).toEqual(['l', 'n', null]);
    expect([...initialKeys(CHOICES, { conditions: [] })]).toEqual(['l', 'n', null]);
  });

  it('is no filter when everything is checked, else the checked keys in order', () => {
    expect(valueFilterOf(CHOICES, new Set(['l', 'n', null]))).toBeNull();
    expect(valueFilterOf(CHOICES, new Set([null, 'l']))).toEqual({ values: ['l', null] });
  });

  it('checks and unchecks some values and leaves the others', () => {
    const checked = new Set(['l', null]);
    expect([...withKeys(checked, [CHOICES[1]], true)]).toEqual(['l', null, 'n']);
    expect([...withKeys(checked, [CHOICES[0]], false)]).toEqual([null]);
    expect([...checked]).toEqual(['l', null]);
  });

  it('compares sets whatever their order', () => {
    expect(areSameKeys(new Set(['a', null]), new Set([null, 'a']))).toBe(true);
    expect(areSameKeys(new Set(['a']), new Set(['b']))).toBe(false);
    expect(areSameKeys(new Set(['a']), new Set(['a', 'b']))).toBe(false);
  });
});
