import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';
import { HeaderMenuState } from '../features/menu/header-menu-state';
import { columnSubject } from '../features/resizing/resize-subject';
import { GestureList } from './gestures';
import { LayoutSwitch } from './layout-switch';
import { settle, useGrid } from './testing/grid-dom';

/*
 * The order of the effects the WjGrid constructor registers (src/grid/README.md, "Behaviour that
 * must not move"): the gesture of a column that leaves the grid ends before that column's menu
 * closes, so the menu cannot take focus from a gesture that still runs. The DOM cannot reach a
 * gesture and a menu on the same column at once, so the spec sets both through the instances.
 */

interface Row {
  id: number;
  name: string;
  age: number;
}

@Component({
  imports: [WjGrid],
  template: `<wj-grid
    ariaLabel="People"
    [cardBelow]="cardBelow()"
    [columns]="columns()"
    [rows]="rows"
  />`,
})
class OrderHost {
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly columns = signal<readonly WjGridColumn<Row>[]>([
    { id: 'name', header: 'Name', field: 'name', resizable: true, width: 10 },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ]);
  readonly rows: readonly Row[] = [{ id: 0, name: 'Anna', age: 30 }];
}

describe('WjGrid effect registration order (ADR-0007)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ends the gesture of a removed column before closing its menu', async () => {
    const fixture = TestBed.createComponent(OrderHost);
    useGrid(fixture);
    await settle();
    const grid = fixture.debugElement.query(By.directive(WjGrid)).componentInstance as WjGrid<Row>;
    const name = grid['columnModel'].resolved()[0];
    grid['resizing'].enterResizeMode(columnSubject(name, 10), 'now');
    grid['menu'].menuTarget.set({ kind: 'column', columnId: name.id });
    const endGesture = vi.spyOn(GestureList.prototype, 'endGesture');
    const closeMenu = vi.spyOn(HeaderMenuState.prototype, 'closeMenu');

    fixture.componentInstance.columns.update((columns) => columns.slice(1));
    await settle();

    expect(endGesture).toHaveBeenCalled();
    expect(closeMenu).toHaveBeenCalled();
    expect(endGesture.mock.invocationCallOrder[0]).toBeLessThan(
      closeMenu.mock.invocationCallOrder[0],
    );
  });

  it('switches the layout after the gesture and the menu of a removed column ended (#328)', async () => {
    const fixture = TestBed.createComponent(OrderHost);
    useGrid(fixture);
    await settle();
    const grid = fixture.debugElement.query(By.directive(WjGrid)).componentInstance as WjGrid<Row>;
    const name = grid['columnModel'].resolved()[0];
    grid['resizing'].enterResizeMode(columnSubject(name, 10), 'now');
    grid['menu'].menuTarget.set({ kind: 'column', columnId: name.id });
    const closeMenu = vi.spyOn(HeaderMenuState.prototype, 'closeMenu');
    const rowsChange = vi.spyOn(LayoutSwitch.prototype, 'rowsChange');

    fixture.componentInstance.columns.update((columns) => columns.slice(1));
    fixture.componentInstance.cardBelow.set(1000);
    await settle();

    expect(rowsChange.mock.calls[0][0].layout).toBe('cards');
    expect(closeMenu.mock.invocationCallOrder[0]).toBeLessThan(
      rowsChange.mock.invocationCallOrder[0],
    );
  });
});
