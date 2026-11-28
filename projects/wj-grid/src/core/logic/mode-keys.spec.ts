import { IGNORED, ModeKey, isHorizontalArrow, isIgnoredInModalMode } from './mode-keys';

function key(name: string, modifiers: Partial<Omit<ModeKey, 'key'>> = {}): ModeKey {
  return {
    key: name,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    ...modifiers,
  };
}

describe('isHorizontalArrow', () => {
  it('is true only for ArrowLeft and ArrowRight', () => {
    expect(isHorizontalArrow(key('ArrowLeft'))).toBe(true);
    expect(isHorizontalArrow(key('ArrowRight'))).toBe(true);
    expect(isHorizontalArrow(key('ArrowUp'))).toBe(false);
    expect(isHorizontalArrow(key('Home'))).toBe(false);
  });
});

describe('isIgnoredInModalMode', () => {
  it.each([...IGNORED])('ignores %o', (name) => {
    expect(isIgnoredInModalMode(key(name))).toBe(true);
  });

  it('ignores Shift+F10, with or without Ctrl and Alt', () => {
    expect(isIgnoredInModalMode(key('F10', { shiftKey: true }))).toBe(true);
    expect(isIgnoredInModalMode(key('F10', { shiftKey: true, ctrlKey: true, altKey: true }))).toBe(
      true,
    );
  });

  it('leaves F10 alone, Escape and letters to their own rules', () => {
    expect(isIgnoredInModalMode(key('F10'))).toBe(false);
    expect(isIgnoredInModalMode(key('Escape'))).toBe(false);
    expect(isIgnoredInModalMode(key('a'))).toBe(false);
  });
});
