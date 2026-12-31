import { fitName, wrapText } from './chart-text';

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

describe('wrapText (#891)', () => {
  it.each([
    ['is one line when it fits', 'Sales here', 10, ['Sales here']],
    ['goes on in a new line at a space', 'Sales of the shops', 9, ['Sales of', 'the shops']],
    ['breaks a word that is too long', 'December 2025', 5, ['Decem', 'ber', '2025']],
    [
      'keeps the spaces inside a number',
      '1\u00a0234\u202f567\u00a0€ (25%)',
      12,
      ['1\u00a0234\u202f567\u00a0€', '(25%)'],
    ],
    ['has a letter in each line at least', 'ab', 0, ['a', 'b']],
    ['has no line when it is empty', ' ', 5, []],
  ])('a text %s', (_, text, letters, expected) => {
    expect(wrapText(text, letters, (part) => part.length)).toEqual(expected);
  });
});
