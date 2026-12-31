import { onScreen } from './pdf-screen-order';

describe('the order of a text on the screen', () => {
  it('is that of the text, without letters from right to left', () => {
    expect(onScreen('Łódź (12)', false)).toBe('Łódź (12)');
    expect(onScreen('abc 12', true)).toBe('abc 12');
  });

  it('turns the letters from right to left, with what is between them', () => {
    expect(onScreen('שלום', true)).toBe('םולש');
    expect(onScreen('שלום, עולם', false)).toBe('םלוע ,םולש');
    expect(onScreen('א (ב) ג', true)).toBe('ג )ב( א');
    expect(onScreen('abc אב 12', false)).toBe('abc בא 12');
  });

  it('turns a letter with its marks', () => {
    expect(onScreen('וֹ', true)).toBe('\u05b9ו');
    expect(onScreen('a \u{10d00}\u{10d01}', false)).toBe('a \u{10d01}\u{10d00}');
  });

  it('goes from the last part to the first in a paragraph from right to left', () => {
    expect(onScreen('אב abc 12', true)).toBe('abc 12 בא');
    expect(onScreen('אב 12 גד', true)).toBe('דג 12 בא');
    expect(onScreen('אב (abc)', true)).toBe('(abc) בא');
  });

  it('leaves out the marks of direction, which it has followed', () => {
    expect(onScreen('\u200f1,234 ₪', true)).toBe('1,234 ₪');
    expect(onScreen('\u2067אב\u2069 c', false)).toBe('בא c');
  });
});
