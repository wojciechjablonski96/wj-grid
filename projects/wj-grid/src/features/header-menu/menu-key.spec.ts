import { isMenuKey } from './menu-key';

const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

describe('isMenuKey', () => {
  it('is Alt+ArrowDown, Shift+F10 or ContextMenu', () => {
    expect(isMenuKey(key({ key: 'ArrowDown', altKey: true }))).toBe(true);
    expect(isMenuKey(key({ key: 'F10', shiftKey: true }))).toBe(true);
    expect(isMenuKey(key({ key: 'ContextMenu' }))).toBe(true);
  });

  it('is none of them with another modifier, or without its own', () => {
    expect(isMenuKey(key({ key: 'ArrowDown' }))).toBe(false);
    expect(isMenuKey(key({ key: 'ArrowDown', altKey: true, shiftKey: true }))).toBe(false);
    expect(isMenuKey(key({ key: 'F10' }))).toBe(false);
    expect(isMenuKey(key({ key: 'F10', shiftKey: true, ctrlKey: true }))).toBe(false);
    expect(isMenuKey(key({ key: 'ContextMenu', metaKey: true }))).toBe(false);
  });
});
