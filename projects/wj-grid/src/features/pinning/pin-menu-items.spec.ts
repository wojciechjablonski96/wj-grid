import type { MenuItem } from '../../core/contracts/menu-contributor';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { PinMenuState, pinMenuItems } from './pin-menu-items';

/* The pin items of a header's menu. */

const T = WJ_GRID_EN.texts;
const FREE = { start: true, end: true };

function pinOf(state: Partial<PinMenuState> = {}): MenuItem[] {
  return pinMenuItems({ side: 'none', paused: false, canPin: FREE, rtl: false, ...state }, T);
}

function checked(items: MenuItem[]): Record<string, boolean> {
  return Object.fromEntries(
    items.filter((item) => item.kind === 'radio').map((item) => [item.id, !!item.checked]),
  );
}

describe('pinMenuItems', () => {
  it('offers Pin left and Pin right, unchecked, on an unpinned column', () => {
    expect(pinOf()).toEqual([
      {
        id: 'pin-left',
        label: T.menuPinLeft,
        kind: 'radio',
        checked: false,
        group: 'pin',
        icon: 'pin-left',
      },
      {
        id: 'pin-right',
        label: T.menuPinRight,
        kind: 'radio',
        checked: false,
        group: 'pin',
        icon: 'pin-right',
      },
    ]);
  });

  it.each([
    { side: 'start', rtl: false, left: true },
    { side: 'end', rtl: false, left: false },
    { side: 'start', rtl: true, left: false },
    { side: 'end', rtl: true, left: true },
  ] as const)(
    'checks the physical side of $side (rtl: $rtl) and offers Unpin',
    ({ side, rtl, left }) => {
      const items = pinOf({ side, rtl });

      expect(items.map((item) => item.id)).toEqual(['pin-left', 'pin-right', 'unpin']);
      expect(checked(items)).toEqual({ 'pin-left': left, 'pin-right': !left });
      expect(items[2]).toEqual({
        id: 'unpin',
        label: T.menuUnpin,
        kind: 'command',
        group: 'pin',
        icon: 'pin-off',
      });
    },
  );

  it.each([
    { canPin: { start: false, end: true }, rtl: false, off: 'pin-left' },
    { canPin: { start: true, end: false }, rtl: false, off: 'pin-right' },
    { canPin: { start: false, end: true }, rtl: true, off: 'pin-right' },
    { canPin: { start: true, end: false }, rtl: true, off: 'pin-left' },
  ] as const)(
    'disables a radio that would pause its side, with a hint ($off, rtl: $rtl)',
    ({ canPin, rtl, off }) => {
      const items = pinOf({ canPin, rtl });
      const item = items.find((candidate) => candidate.id === off)!;
      const other = items.find((item) => item.id !== off)!;

      expect(item.disabled).toBe(true);
      expect(item.hint).toBe(T.pinNoSpace);
      expect(other.disabled).toBeFalsy();
      expect(other.hint).toBeUndefined();
    },
  );

  it('keeps the checked radio of a paused side enabled, with its hint, and Unpin', () => {
    const items = pinOf({ side: 'end', paused: true, canPin: { start: true, end: false } });

    expect(items.map((item) => [item.id, !!item.checked, !!item.disabled, item.hint])).toEqual([
      ['pin-left', false, false, undefined],
      ['pin-right', true, false, T.pinPaused],
      ['unpin', false, false, undefined],
    ]);
  });

  it('disables both radios when neither side has room', () => {
    const items = pinOf({ canPin: { start: false, end: false } });

    expect(items.map((item) => [item.id, item.disabled])).toEqual([
      ['pin-left', true],
      ['pin-right', true],
    ]);
  });
});
