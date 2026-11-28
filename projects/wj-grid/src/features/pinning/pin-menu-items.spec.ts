import type { MenuItem } from '../../core/contracts/menu-contributor';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { PinMenuState, pinMenuItems } from './pin-menu-items';

/* The pin items of a header's menu (docs/designs/wj-grid-263-column-pinning.md § 9, D7, D8). */

const T = WJ_GRID_EN.texts;
const FREE = { start: true, end: true };

function pinOf(state: Partial<PinMenuState> = {}): MenuItem[] {
  return pinMenuItems({ side: 'none', paused: false, canPin: FREE, rtl: false, ...state }, T);
}

function checked(items: MenuItem[]): Record<string, boolean> {
  return Object.fromEntries(
    items.filter((i) => i.kind === 'radio').map((i) => [i.id, !!i.checked]),
  );
}

describe('pinMenuItems', () => {
  it('#263 D7: offers Pin left and Pin right, unchecked, on an unpinned column', () => {
    expect(pinOf()).toEqual([
      { id: 'pin-left', label: T.menuPinLeft, kind: 'radio', checked: false, group: 'pin' },
      { id: 'pin-right', label: T.menuPinRight, kind: 'radio', checked: false, group: 'pin' },
    ]);
  });

  it.each([
    { side: 'start', rtl: false, left: true },
    { side: 'end', rtl: false, left: false },
    { side: 'start', rtl: true, left: false },
    { side: 'end', rtl: true, left: true },
  ] as const)(
    '#263 D7: checks the physical side of $side (rtl: $rtl) and offers Unpin',
    ({ side, rtl, left }) => {
      const items = pinOf({ side, rtl });

      expect(items.map((i) => i.id)).toEqual(['pin-left', 'pin-right', 'unpin']);
      expect(checked(items)).toEqual({ 'pin-left': left, 'pin-right': !left });
      expect(items[2]).toEqual({ id: 'unpin', label: T.menuUnpin, kind: 'command', group: 'pin' });
    },
  );

  it.each([
    { canPin: { start: false, end: true }, rtl: false, off: 'pin-left' },
    { canPin: { start: true, end: false }, rtl: false, off: 'pin-right' },
    { canPin: { start: false, end: true }, rtl: true, off: 'pin-right' },
    { canPin: { start: true, end: false }, rtl: true, off: 'pin-left' },
  ] as const)(
    '#263 D8: disables a radio that would pause its side, with a hint ($off, rtl: $rtl)',
    ({ canPin, rtl, off }) => {
      const items = pinOf({ canPin, rtl });
      const item = items.find((i) => i.id === off)!;
      const other = items.find((i) => i.id !== off)!;

      expect(item.disabled).toBe(true);
      expect(item.hint).toBe(T.pinNoSpace);
      expect(other.disabled).toBeFalsy();
      expect(other.hint).toBeUndefined();
    },
  );

  it('#263 D8: keeps the checked radio of a paused side enabled, with its hint, and Unpin', () => {
    const items = pinOf({ side: 'end', paused: true, canPin: { start: true, end: false } });

    expect(items.map((i) => [i.id, !!i.checked, !!i.disabled, i.hint])).toEqual([
      ['pin-left', false, false, undefined],
      ['pin-right', true, false, T.pinPaused],
      ['unpin', false, false, undefined],
    ]);
  });

  it('#263 D8: disables both radios when neither side has room', () => {
    const items = pinOf({ canPin: { start: false, end: false } });

    expect(items.map((i) => [i.id, i.disabled])).toEqual([
      ['pin-left', true],
      ['pin-right', true],
    ]);
  });
});
