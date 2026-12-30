import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { contrast, layered } from './testing/contrast';
import { active, gridElement, press, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="height: 20rem; width: 40rem"
      pinColumns
      [columns]="columns"
      [rows]="rows"
    />
  `,
})
class Host {
  readonly rows = people(3);
  // The first is too wide to be pinned: its menu has disabled items.
  readonly columns: WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, width: 30 },
    { id: 'city', header: 'City', field: 'city' },
  ];
}

describe('WjGrid, the focused menu item (#722)', () => {
  it.each(['light', 'dark'])('has a line of enough contrast around it, %s', async (scheme) => {
    const fixture = TestBed.createComponent(Host);
    (fixture.nativeElement as HTMLElement).style.colorScheme = scheme;
    useGrid(fixture);
    await settle();
    gridElement().querySelector<HTMLElement>('[role=columnheader]')!.focus();
    // Keys without Alt first: after a mouse, Alt+ArrowDown alone does not turn `:focus-visible` on.
    await press('{ArrowRight}{ArrowLeft}');
    await press('{Alt>}{ArrowDown}{/Alt}');

    const menu = active().closest('[role=menu]')!;
    const items = menu.querySelectorAll('.item');
    const disabled: boolean[] = [];
    for (const item of items) {
      expect(active()).toBe(item);
      const { outlineStyle, outlineColor, backgroundColor, opacity } = getComputedStyle(item);
      expect({ outlineStyle, opacity }).toEqual({ outlineStyle: 'solid', opacity: '1' });
      const behind = layered(getComputedStyle(menu).backgroundColor, backgroundColor);
      expect(contrast(outlineColor, behind)).toBeGreaterThanOrEqual(3);
      disabled.push(item.ariaDisabled === 'true');
      await press('{ArrowDown}');
    }
    expect(disabled).toContain(true);
    expect(disabled).toContain(false);
  });
});
