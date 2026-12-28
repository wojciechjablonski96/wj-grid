import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { press, settle, useGrid } from './testing/grid-dom';

interface Person {
  readonly id: number;
  readonly name: string;
}

@Component({
  imports: [WjGrid],
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `
    <button type="button">Elsewhere</button>
    <div class="box" style="height: 15rem; overflow: auto">
      <wj-grid
        ariaLabel="People"
        cellSelection
        rowEditing
        style="height: 20rem; width: 40rem"
        [cellMenu]="true"
        [columns]="columns"
        [rowId]="rowId"
        [rows]="rows"
        (rowEditEnd)="log.push('end')"
      />
    </div>
  `,
})
class ShadowHost {
  readonly rows: readonly Person[] = Array.from({ length: 50 }, (_, index) => ({
    id: index + 1,
    name: `n${index + 1}`,
  }));
  readonly rowId = (row: Person): number => row.id;
  readonly columns = [
    {
      id: 'name',
      header: 'Name',
      field: 'name' as const,
      editable: true,
      sortable: true,
      validate: (value: unknown) => (value === 'bad' ? 'Not this' : null),
    },
  ];
  readonly log: string[] = [];
}

let host: ShadowHost;
let root: ShadowRoot;

async function setUp(): Promise<void> {
  const fixture = TestBed.createComponent(ShadowHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  await fixture.whenStable();
  root = (fixture.nativeElement as HTMLElement).shadowRoot!;
  await settle();
}

const cell = (text: string): HTMLElement =>
  Array.from(root.querySelectorAll<HTMLElement>('[role=gridcell]')).find(
    (element) => element.textContent.trim() === text,
  )!;
const menu = (): HTMLElement | null => root.querySelector('[role=menu]');

async function openHeaderMenu(): Promise<void> {
  root.querySelector<HTMLElement>('[role=columnheader]')!.focus();
  await press('{Alt>}{ArrowDown}{/Alt}');
}

describe('a grid inside a shadow root (#713)', () => {
  it('copies the focused cell', async () => {
    await setUp();
    cell('n1').focus();
    await settle();
    const event = new ClipboardEvent('copy', {
      clipboardData: new DataTransfer(),
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    cell('n1').dispatchEvent(event);
    expect(event.clipboardData!.getData('text/plain')).toBe('n1');
  });

  it('ends the editing of a row when focus leaves the row, not before', async () => {
    await setUp();
    cell('n1').focus();
    await press('{F2}x{Enter}');
    expect(host.log).toEqual([]);
    await userEvent.click(root.querySelector('button')!);
    await settle();
    expect(host.log).toEqual(['end']);
  });

  it('a click chooses an item of a menu', async () => {
    await setUp();
    await openHeaderMenu();
    const item = root.querySelector<HTMLElement>('[role^=menuitem]')!;
    // A press takes its time: the menu must still be there when the button is let go.
    item.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    await settle();
    expect(menu()).not.toBeNull();
    await userEvent.click(item);
    await settle();
    expect(menu()).toBeNull();
    expect(root.querySelector('[role=columnheader]')!.getAttribute('aria-sort')).toBe('ascending');
  });

  it('gives focus back to the header when a menu closes', async () => {
    await setUp();
    await openHeaderMenu();
    expect(menu()!.contains(root.activeElement)).toBe(true);
    await press('{Escape}');
    expect(root.activeElement).toBe(root.querySelector('[role=columnheader]'));
  });

  it('closes a menu when the grid scrolls under it', async () => {
    await setUp();
    await openHeaderMenu();
    root.querySelector('wj-grid')!.scrollBy({ top: 200, behavior: 'instant' });
    await settle();
    expect(menu()).toBeNull();
  });

  it('the message of a field follows its cell when a box around the grid scrolls', async () => {
    await setUp();
    cell('n3').focus();
    await press('{F2}{Control>}a{/Control}bad{Enter}');
    const top = (): number =>
      root.querySelector('wj-grid-cell-message .message')!.getBoundingClientRect().top;
    const before = top();
    const box = root.querySelector('.box')!;
    // Read at once: a render, whatever it is for, would place the message too.
    box.scrollBy({ top: 40, behavior: 'instant' });
    box.dispatchEvent(new Event('scroll'));
    expect(box.scrollTop).toBe(40);
    expect(top()).toBeCloseTo(before - 40, 0);
  });
});
