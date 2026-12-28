import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { PinSide, wouldPause } from '../../core/logic/pin-layout';
import type { WjGridPin } from '../../core/model/wj-grid-column-base';
import type { PinningPort } from '../../core/contracts/pinning-port';
import { PinItemId, PinMenuState, pinMenuItems } from './pin-menu-items';

/**
 * Pinning from the header menu: the pin items, and the pin they run. The pin items never give a
 * column a menu on their own; they give every group cell one (#449, D4), and act on the whole
 * group.
 */
export class ColumnPinning<T> implements MenuContributor<T> {
  constructor(private readonly port: PinningPort<T>) {}

  offersItems(): boolean {
    return false;
  }

  /** None without `pinColumns`. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return this.port.pinColumns()
      ? pinMenuItems(this.pinStateOf(column.id), this.port.intl.texts())
      : [];
  }

  runMenuItem(columnId: string, id: string): void {
    const pin = this.chosenPin(id);
    if (pin === null || (this.port.columnModel.chosenSides().get(columnId) ?? 'none') === pin) {
      return;
    }
    this.port.columnModel.pin(columnId, pin);
    this.activateHeader(columnId);
    const texts = this.port.intl.texts();
    const header = this.port.columnModel.headerOf(columnId);
    this.announce(
      pin,
      () => texts.columnPinnedLeft(header),
      () => texts.columnPinnedRight(header),
      () => texts.columnUnpinned(header),
    );
  }

  /** Pin items on every group cell, with `pinColumns` (#449, D4). */
  offersGroupItems(): boolean {
    return this.port.pinColumns();
  }

  /** The pin items for the whole group the cell belongs to, all fragments included (D5, D6). */
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[] {
    if (!this.port.pinColumns()) {
      return [];
    }
    const ids = this.groupIds(fragment.target.groupId);
    return ids.length > 0 ? pinMenuItems(this.pinStateOfMany(ids), this.port.intl.texts()) : [];
  }

  /**
   * Pins or unpins every shown column of the group in one `pinning` write; the group cell over
   * the origin column becomes active and is revealed where it lands, and the change is
   * announced. The side the whole group already has does nothing (D6, D9).
   */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void {
    const pin = this.chosenPin(id);
    const ids = this.groupIds(fragment.target.groupId);
    if (pin === null || ids.length === 0 || this.commonSide(ids) === pin) {
      return;
    }
    this.port.columnModel.pinMany(ids, pin);
    const { groupId, originColumnId } = fragment.target;
    this.port.focus.activateGroup(groupId, originColumnId, { reveal: 'nearest' });
    const texts = this.port.intl.texts();
    const header = fragment.header;
    this.announce(
      pin,
      () => texts.groupPinnedLeft(header),
      () => texts.groupPinnedRight(header),
      () => texts.groupUnpinned(header),
    );
  }

  /** The logical side a pin item chooses, or null for an id that is not one. */
  private chosenPin(id: string): WjGridPin | null {
    const rtl = this.port.isRtl();
    switch (id as PinItemId) {
      case 'pin-left':
        return rtl ? 'end' : 'start';
      case 'pin-right':
        return rtl ? 'start' : 'end';
      case 'unpin':
        return 'none';
      default:
        return null;
    }
  }

  private pinStateOf(columnId: string): PinMenuState {
    return this.pinStateOfMany([columnId]);
  }

  /** The pin state of a column (one id) or of a group's shown columns. */
  private pinStateOfMany(ids: readonly string[]): PinMenuState {
    const model = this.port.columnModel;
    const sides = model.chosenSides();
    const side = this.commonSide(ids);
    const shown = model
      .resolved()
      .map((column) => ({ id: column.id, width: model.pinnedWidth(column) }));
    const width = model.widthRem();
    const canPin = (pin: PinSide): boolean =>
      side === pin || !wouldPause(shown, sides, width, ids, pin);
    const stuck = model.pinLayout().side;
    return {
      side,
      paused: side !== null && side !== 'none' && ids.some((id) => !stuck.has(id)),
      canPin: { start: canPin('start'), end: canPin('end') },
      rtl: this.port.isRtl(),
    };
  }

  /** The side every one of `ids` is pinned to, or null when they differ. */
  private commonSide(ids: readonly string[]): WjGridPin | null {
    const sides = this.port.columnModel.chosenSides();
    const side = sides.get(ids[0]) ?? 'none';
    return ids.every((id) => (sides.get(id) ?? 'none') === side) ? side : null;
  }

  /** The shown columns of a group, nested groups included, in display order. */
  private groupIds(groupId: string): readonly string[] {
    const model = this.port.columnModel;
    const chains = model.moveGroups().chains;
    return model
      .resolved()
      .filter((column) => chains.get(column.id)?.includes(groupId))
      .map((column) => column.id);
  }

  /** Focus stays on the column's header, which is revealed where it lands. */
  private activateHeader(columnId: string): void {
    const index = this.port.columnModel.resolved().findIndex((column) => column.id === columnId);
    if (index >= 0) {
      this.port.focus.activate({ row: 0, column: index }, { reveal: 'nearest' });
    }
  }

  /** Announces the new side after the focus move; left and right are physical. */
  private announce(
    pin: WjGridPin,
    left: () => string,
    right: () => string,
    unpinned: () => string,
  ): void {
    const isLeft = (pin === 'start') !== this.port.isRtl();
    this.port.announcer.announceLater(() =>
      pin === 'none' ? unpinned() : isLeft ? left() : right(),
    );
  }
}
