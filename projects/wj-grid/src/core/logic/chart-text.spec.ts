import { fitName } from './chart-text';

const fit = (name: readonly string[], letters: number) =>
  fitName(name, letters, (text) => text.length);

describe('fitName (#891)', () => {
  it.each([
    ['is whole when it fits', ['2025', 'Q1'], 8, '2025, Q1'],
    ['loses its first parts', ['2025', 'Q1'], 5, '… Q1'],
    ['loses as few as it can', ['A', 'B', 'C'], 6, '… B, C'],
    ['is cut when its last part is too long', ['2025', 'December'], 6, 'Decem…'],
    ['has no space before the cut', ['New York'], 5, 'New…'],
    ['is empty when not even a letter fits', ['December'], 1, ''],
  ])('a name %s', (_, name, letters, expected) => {
    expect(fit(name, letters)).toBe(expected);
  });

  it('does not cut a character in two', () => {
    expect(fit(['👍👍👍👍'], 5)).toBe('👍👍…');
  });
});
