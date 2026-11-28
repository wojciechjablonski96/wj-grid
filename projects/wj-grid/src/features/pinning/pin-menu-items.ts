import type { MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { PinSide } from '../../core/logic/pin-layout';
import type { WjGridPin } from '../../core/model/wj-grid-column';

/** The ids of the pin items. */
export type PinItemId = 'pin-left' | 'pin-right' | 'unpin';

/** What the pin items depend on (#263, § 9); sides are logical, labels physical. */
export interface PinMenuState {
  /** The column's chosen side. */
  readonly side: WjGridPin;
  /** The column is pinned, but its side does not stick: the grid is too narrow (D5). */
  readonly paused: boolean;
  /** Pinning the column to a side would not pause that side (D8). */
  readonly canPin: Readonly<Record<PinSide, boolean>>;
  /** Right-to-left: the start side is on the right. */
  readonly rtl: boolean;
}

/**
 * Pin left and Pin right, radios with the current side checked, then Unpin for a pinned column
 * (#263 D7). A radio that would pause its side is disabled with a hint; the checked radio of a
 * paused side says so (D8).
 */
export function pinMenuItems(pin: PinMenuState, texts: WjGridTexts): MenuItem[] {
  const left: PinSide = pin.rtl ? 'end' : 'start';
  const right: PinSide = pin.rtl ? 'start' : 'end';
  const radio = (id: PinItemId, label: string, side: PinSide): MenuItem => {
    if (pin.side === side) {
      return {
        id,
        label,
        kind: 'radio',
        checked: true,
        group: 'pin',
        ...(pin.paused ? { hint: texts.pinPaused } : {}),
      };
    }
    return pin.canPin[side]
      ? { id, label, kind: 'radio', checked: false, group: 'pin' }
      : {
          id,
          label,
          kind: 'radio',
          checked: false,
          group: 'pin',
          disabled: true,
          hint: texts.pinNoSpace,
        };
  };
  const items = [
    radio('pin-left', texts.menuPinLeft, left),
    radio('pin-right', texts.menuPinRight, right),
  ];
  if (pin.side !== 'none') {
    items.push({ id: 'unpin', label: texts.menuUnpin, kind: 'command', group: 'pin' });
  }
  return items;
}
