import { wrapIndex } from './wrap-index';

describe('wrapIndex', () => {
  it('wraps one step past either end', () => {
    expect(wrapIndex(-1, 4)).toBe(3);
    expect(wrapIndex(4, 4)).toBe(0);
  });

  it('keeps an index inside the range', () => {
    expect(wrapIndex(0, 4)).toBe(0);
    expect(wrapIndex(2, 4)).toBe(2);
  });

  it('returns -1 when there is nothing to wrap into', () => {
    expect(wrapIndex(0, 0)).toBe(-1);
    expect(wrapIndex(-1, 0)).toBe(-1);
  });
});
