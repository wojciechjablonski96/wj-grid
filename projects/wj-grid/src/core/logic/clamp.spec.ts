import { clamp } from './clamp';

describe('clamp', () => {
  it('keeps a value inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it('raises a value below the range to the minimum', () => {
    expect(clamp(-3, 0, 10)).toBe(0);
  });

  it('lowers a value above the range to the maximum', () => {
    expect(clamp(12, 0, 10)).toBe(10);
  });
});
