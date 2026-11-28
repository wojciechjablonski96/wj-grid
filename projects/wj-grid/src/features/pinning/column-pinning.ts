import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { PinSide, wouldPause } from '../../core/logic/pin-layout';
import type { WjGridPin } from '../../core/model/wj-grid-column';
import type { PinningPort } from '../../core/contracts/pinning-port';
import { PinItemId, PinMenuState, pinMenuItems } from './pin-menu-items';

/**
 * Pinning from the header menu (#263, § 9): the pin items, and the pin they run. The pin items
 * never give a column a menu on their own (D7).
 */
export class ColumnPinning<T> implements MenuContributor<T> {
  constructor(private readonly port: PinningPort<T>) {}

  offersItems(): boolean {
    return false;
  }

  /** None without `pinColumns` (D2). */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return this.port.pinColumns()
      ? pinMenuItems(this.pinStateOf(column.id), this.port.intl.texts())
      : [];
  }

  runMenuItem(columnId: string, id: string): void {
    const rtl = this.port.isRtl();
    switch (id as PinItemId) {
      case 'pin-left':
        this.pin(columnId, rtl ? 'end' : 'start');
        break;
      case 'pin-right':
        this.pin(columnId, rtl ? 'start' : 'end');
        break;
      case 'unpin':
        this.pin(columnId, 'none');
        break;
    }
  }

  private pinStateOf(columnId: string): PinMenuState {
    const model = this.port.columnModel;
    const sides = model.chosenSides();
    const side = sides.get(columnId) ?? 'none';
    const shown = model.resolved().map((c) => ({ id: c.id, width: model.pinnedWidth(c) }));
    const width = model.widthRem();
    const canPin = (pin: PinSide): boolean =>
      side === pin || !wouldPause(shown, sides, width, columnId, pin);
    return {
      side,
      paused: side !== 'none' && !model.pinLayout().side.has(columnId),
      canPin: { start: canPin('start'), end: canPin('end') },
      rtl: this.port.isRtl(),
    };
  }

  /**
   * Pins or unpins a column (#263 D7, D14): one `pinning` write, focus stays on the column's
   * header, which is revealed where it lands, and the change is announced. The checked side
   * does nothing.
   */
  private pin(columnId: string, pin: WjGridPin): void {
    const model = this.port.columnModel;
    if ((model.chosenSides().get(columnId) ?? 'none') === pin) {
      return;
    }
    model.pin(columnId, pin);
    const col = model.resolved().findIndex((c) => c.id === columnId);
    if (col >= 0) {
      this.port.focus.activate({ row: 0, col }, { reveal: 'nearest' });
    }
    const texts = this.port.intl.texts();
    const header = model.headerOf(columnId);
    const left = (pin === 'start') !== this.port.isRtl();
    this.port.announcer.announceLater(() =>
      pin === 'none'
        ? texts.columnUnpinned(header)
        : left
          ? texts.columnPinnedLeft(header)
          : texts.columnPinnedRight(header),
    );
  }
}
