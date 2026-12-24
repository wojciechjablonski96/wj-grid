import { rangeBetween, toggleAll, withRange } from './row-selection';

describe('rangeBetween (#275, D4)', () => {
  const shown = ['a', 'b', 'c', 'd'];

  it('has both ends, in display order, whichever comes first', () => {
    expect(rangeBetween(shown, 'b', 'd')).toEqual(['b', 'c', 'd']);
    expect(rangeBetween(shown, 'd', 'b')).toEqual(['b', 'c', 'd']);
    expect(rangeBetween(shown, 'c', 'c')).toEqual(['c']);
  });

  it('is empty when an end is not shown', () => {
    expect(rangeBetween(shown, 'x', 'b')).toEqual([]);
    expect(rangeBetween(shown, 'b', 'x')).toEqual([]);
  });
});

describe('withRange (#275, D4)', () => {
  it('adds to the base what it does not have', () => {
    expect(withRange(['z', 'b'], ['a', 'b', 'c'])).toEqual(['z', 'b', 'a', 'c']);
  });

  it('gives back rows when the range gets shorter', () => {
    const base = ['z'];
    expect(withRange(base, ['a', 'b', 'c'])).toEqual(['z', 'a', 'b', 'c']);
    expect(withRange(base, ['a', 'b'])).toEqual(['z', 'a', 'b']);
  });
});

describe('toggleAll (#275, D5)', () => {
  it('selects every view row, keeping the selected ones the filters hide', () => {
    expect(toggleAll(['hidden', 'b'], ['a', 'b'])).toEqual(['hidden', 'b', 'a']);
  });

  it('unselects the view rows when all of them are selected', () => {
    expect(toggleAll(['hidden', 'b', 'a'], ['a', 'b'])).toEqual(['hidden']);
  });

  it('changes nothing without a view row', () => {
    const keys = ['hidden'];
    expect(toggleAll(keys, [])).toBe(keys);
  });
});
