import type { Signal } from '@angular/core';
import type { MenuContributor, MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridHeaderMenu, WjGridMenuItem } from '../../core/model/wj-grid-menu';

/** The app's items as the menu draws them; the label is the id. */
export function appMenuItems(items: readonly WjGridMenuItem[]): readonly MenuItem[] {
  return items.map(({ label, disabled, hint, icon, startsGroup }) => ({
    id: label,
    label,
    kind: 'command',
    group: 'app',
    disabled,
    hint,
    iconUrl: icon,
    startsGroup,
  }));
}

/** Puts the app's items at the end of the header menu (#278, D2). */
export class AppHeaderItems<T> implements MenuContributor<T> {
  constructor(private readonly headerMenu: Signal<WjGridHeaderMenu | undefined>) {}

  offersItems(column: WjGridColumn<T>): boolean {
    return this.itemsOf(column.id).length > 0;
  }

  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return appMenuItems(this.itemsOf(column.id));
  }

  runMenuItem(columnId: string, id: string): void {
    this.itemsOf(columnId)
      .find((item) => item.label === id)
      ?.run();
  }

  offersGroupItems(): boolean {
    return false;
  }

  groupMenuItems(): readonly MenuItem[] {
    return [];
  }

  runGroupMenuItem(): void {
    // A column group has no items of the app.
  }

  private itemsOf(columnId: string): readonly WjGridMenuItem[] {
    return this.headerMenu()?.(columnId) ?? [];
  }
}
