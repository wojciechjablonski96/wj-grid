import {
  ModifierFlags,
  hasAnyModifier,
  hasCtrlMetaOrAlt,
  isCtrlOrMeta,
  isShiftF10,
} from './key-modifiers';

const NONE: ModifierFlags = { shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

function held(modifiers: Partial<ModifierFlags>): ModifierFlags {
  return { ...NONE, ...modifiers };
}

describe('key modifiers', () => {
  it.each([
    ['no modifier', NONE, false, false, false],
    ['Shift', held({ shiftKey: true }), false, false, true],
    ['Ctrl', held({ ctrlKey: true }), true, true, true],
    ['Meta', held({ metaKey: true }), true, true, true],
    ['Alt', held({ altKey: true }), false, true, true],
    ['Ctrl+Shift', held({ ctrlKey: true, shiftKey: true }), true, true, true],
  ])(
    'with %s: Ctrl or Meta %s, Ctrl, Meta or Alt %s, any %s',
    (_, event, ctrlOrMeta, ctrlMetaOrAlt, any) => {
      expect(isCtrlOrMeta(event)).toBe(ctrlOrMeta);
      expect(hasCtrlMetaOrAlt(event)).toBe(ctrlMetaOrAlt);
      expect(hasAnyModifier(event)).toBe(any);
    },
  );

  it('tells Shift+F10, with or without other modifiers, from F10 alone', () => {
    expect(isShiftF10({ ...NONE, key: 'F10' })).toBe(false);
    expect(isShiftF10({ ...held({ shiftKey: true }), key: 'F10' })).toBe(true);
    expect(isShiftF10({ ...held({ shiftKey: true, ctrlKey: true }), key: 'F10' })).toBe(true);
    expect(isShiftF10({ ...held({ shiftKey: true }), key: 'F9' })).toBe(false);
  });
});
