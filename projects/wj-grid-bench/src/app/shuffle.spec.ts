import { shuffle } from './shuffle';

const numbers = Array.from({ length: 100 }, (_, i) => i);

describe('shuffle', () => {
  it('gives the same order for the same seed (#271)', () => {
    expect(shuffle(numbers, 271)).toEqual(shuffle(numbers, 271));
  });

  it('gives a different order for a different seed (#271)', () => {
    expect(shuffle(numbers, 271)).not.toEqual(shuffle(numbers, 272));
  });

  it('keeps every item and leaves the input unchanged (#271)', () => {
    const input = [...numbers];

    const result = shuffle(input, 271);

    expect(result).not.toEqual(numbers);
    expect([...result].sort((a, b) => a - b)).toEqual(numbers);
    expect(input).toEqual(numbers);
  });
});
