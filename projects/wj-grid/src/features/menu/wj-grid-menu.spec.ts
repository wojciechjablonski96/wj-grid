import { Component, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

import type { MenuItem } from '../../core/contracts/menu-contributor';
import { MenuAnchor, MenuChoice, MenuCloseReason, WjGridMenu } from './wj-grid-menu';

/*
 * The menu of one header on its own:
 * placement, the ARIA menu keys, choosing and closing. The grid's wiring is in
 * wj-grid-menu.spec.ts.
 */

const ITEMS: MenuItem[] = [
  { id: 'resize', label: 'Resize', kind: 'command', group: 'width' },
  { id: 'fit', label: 'Fit', kind: 'command', group: 'width' },
  { id: 'reset-width', label: 'Reset', kind: 'command', group: 'width', disabled: true },
  { id: 'reset-all-widths', label: 'Reset all', kind: 'command', group: 'width' },
];

@Component({
  imports: [WjGridMenu],
  template: `
    <div #header class="header">
      Name
      <span class="menu-glyph"></span>
    </div>
    <button type="button" class="outside">Outside</button>
    @if (open()) {
      <wj-grid-menu
        target="name"
        label="Name column menu"
        idPrefix="g-menu"
        [contributions]="shown()"
        [anchor]="anchor"
        [isLastInputKey]="isLastInputKey"
        (choose)="choose($event)"
        (closed)="closed($event)"
      />
    }
  `,
  styles: '.header { position: absolute; top: 2rem; left: 3rem; width: 10rem; height: 2.5rem; }',
})
class MenuHost {
  readonly open = signal(true);
  /** One contributor's items, unless a test sets several. */
  readonly items = signal<readonly MenuItem[]>(ITEMS);
  readonly contributions = signal<readonly (readonly MenuItem[])[] | null>(null);
  readonly shown = computed(() => this.contributions() ?? [this.items()]);
  isKey = false;
  readonly isLastInputKey = (): boolean => this.isKey;
  readonly choose = vi.fn((choice: MenuChoice) => choice);
  readonly closed = vi.fn((reason: MenuCloseReason) => reason);
  readonly header = (): HTMLElement => document.querySelector<HTMLElement>('.header')!;
  readonly anchor = (): MenuAnchor => ({
    box: this.header().getBoundingClientRect(),
    toggle: this.header().querySelector('.menu-glyph'),
  });
}

let fixture: ComponentFixture<MenuHost>;
let host: MenuHost;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(): Promise<void> {
  fixture = TestBed.createComponent(MenuHost);
  host = fixture.componentInstance;
  await settle();
}

function menu(): HTMLElement {
  return fixture.nativeElement.querySelector('[role=menu]');
}

function items(): HTMLElement[] {
  return Array.from(menu().querySelectorAll<HTMLElement>('.item'));
}

function focused(): string {
  return document.activeElement!.textContent!.trim();
}

function keydown(init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  document.activeElement!.dispatchEvent(event);
  return event;
}

function pointerdown(target: Element): PointerEvent {
  const event = new PointerEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe('WjGridMenu', () => {
  it('opens in the top layer, under its header, on the first enabled item', async () => {
    await setUp();

    expect(menu().matches(':popover-open')).toBe(true);
    const header = host.header().getBoundingClientRect();
    const box = menu().getBoundingClientRect();
    expect(box.top).toBeCloseTo(header.bottom + 4, 0);
    expect(box.left).toBeCloseTo(header.left, 0);
    expect(focused()).toBe('Resize');
  });
  it('asks for the focus ring on its first item after a key only (#789, D3)', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await setUp();
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });

    host.open.set(false);
    await settle();
    host.isKey = true;
    host.open.set(true);
    await settle();
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true, focusVisible: true });

    items()[0].remove();
    host.items.set(ITEMS.slice(1));
    await settle();
    expect(focus).toHaveBeenLastCalledWith({ focusVisible: true });
    focus.mockRestore();
  });
  it('skips a disabled first item when it opens', async () => {
    fixture = TestBed.createComponent(MenuHost);
    host = fixture.componentInstance;
    host.items.set([{ ...ITEMS[0], disabled: true }, ...ITEMS.slice(1)]);
    await settle();

    expect(focused()).toBe('Fit');
  });
  it('has the roles and states of the ARIA menu pattern', async () => {
    await setUp();

    expect(menu().getAttribute('aria-label')).toBe('Name column menu');
    expect(items().map((element) => element.getAttribute('role'))).toEqual(
      Array(4).fill('menuitem'),
    );
    expect(items().map((element) => element.tabIndex)).toEqual([-1, -1, -1, -1]);
    expect(items().map((element) => element.id)).toEqual([
      'g-menu-0-resize',
      'g-menu-0-fit',
      'g-menu-0-reset-width',
      'g-menu-0-reset-all-widths',
    ]);
    expect(items()[2].getAttribute('aria-disabled')).toBe('true');
    expect(items()[2].hasAttribute('disabled')).toBe(false);
    expect(items()[0].hasAttribute('aria-disabled')).toBe(false);
    expect(items()[0].hasAttribute('aria-checked')).toBe(false);
  });
  it('shows a radio item as checked, and separates groups', async () => {
    fixture = TestBed.createComponent(MenuHost);
    host = fixture.componentInstance;
    host.items.set([
      { id: 'resize', label: 'Sorted', kind: 'radio', checked: true, group: 'sort' },
      ...ITEMS,
    ]);
    await settle();

    expect(items()[0].getAttribute('role')).toBe('menuitemradio');
    expect(items()[0].getAttribute('aria-checked')).toBe('true');
    expect(menu().querySelectorAll('[role=separator]').length).toBe(1);
  });
  it('shows a hint under the label, read as the description, not the name', async () => {
    fixture = TestBed.createComponent(MenuHost);
    host = fixture.componentInstance;
    host.items.set([
      ...ITEMS,
      { id: 'pin-left', label: 'Pin left', kind: 'radio', checked: false, group: 'pin' },
      {
        id: 'pin-right',
        label: 'Pin right',
        kind: 'radio',
        checked: false,
        group: 'pin',
        disabled: true,
        hint: 'Not enough space',
      },
    ]);
    await settle();

    const [left, right] = items().slice(4);
    expect(left.hasAttribute('aria-labelledby')).toBe(false);
    expect(left.hasAttribute('aria-describedby')).toBe(false);
    expect(right.getAttribute('aria-disabled')).toBe('true');
    const label = menu().querySelector(`#${right.getAttribute('aria-labelledby')}`);
    const hint = menu().querySelector(`#${right.getAttribute('aria-describedby')}`);
    expect(label?.textContent).toBe('Pin right');
    expect(hint?.textContent).toBe('Not enough space');
    expect(right.contains(hint)).toBe(true);
    expect(hint!.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      label!.getBoundingClientRect().bottom - 1,
    );
  });
});

describe('WjGridMenu: several contributors', () => {
  const SORT: MenuItem[] = [
    { id: 'sort-caption', label: 'Sorted by Name', kind: 'caption', group: 'sort' },
    { id: 'sort-asc', label: 'Ascending', kind: 'radio', checked: true, group: 'sort' },
    { id: 'sort-desc', label: 'Descending', kind: 'radio', checked: false, group: 'sort' },
    { id: 'sort-add', label: 'Add to sort', kind: 'command', group: 'sort' },
  ];
  const PIN: MenuItem[] = [
    { id: 'pin-left', label: 'Pin left', kind: 'radio', checked: false, group: 'pin' },
  ];

  async function setUpSeveral(): Promise<void> {
    fixture = TestBed.createComponent(MenuHost);
    host = fixture.componentInstance;
    host.contributions.set([SORT, ITEMS, PIN]);
    await settle();
  }

  it('shows a caption as text, outside the items, and opens on the first item', async () => {
    await setUpSeveral();
    const caption = menu().querySelector<HTMLElement>('.caption')!;

    expect(caption.textContent!.trim()).toBe('Sorted by Name');
    expect(caption.hasAttribute('role')).toBe(false);
    expect(caption.hasAttribute('tabindex')).toBe(false);
    expect(items().map((element) => element.textContent!.trim())[0]).toBe('Ascending');
    expect(focused()).toBe('Ascending');
  });

  it("the caption describes its own contributor's radios only", async () => {
    await setUpSeveral();
    const caption = menu().querySelector<HTMLElement>('.caption')!;
    const byText = (text: string) =>
      items().find((element) => element.textContent!.trim() === text)!;

    expect(byText('Ascending').getAttribute('aria-describedby')).toBe(caption.id);
    expect(byText('Descending').getAttribute('aria-describedby')).toBe(caption.id);
    expect(byText('Add to sort').hasAttribute('aria-describedby')).toBe(false);
    expect(byText('Pin left').hasAttribute('aria-describedby')).toBe(false);
  });

  it('arrows skip the caption and wrap past it', async () => {
    await setUpSeveral();

    await userEvent.keyboard('{ArrowUp}');
    expect(focused()).toBe('Pin left');
    await userEvent.keyboard('{End}{ArrowDown}');
    expect(focused()).toBe('Ascending');
  });

  it('gives ids per contributor and says which contributor a choice belongs to', async () => {
    await setUpSeveral();

    expect(items().map((element) => element.id)).toEqual([
      'g-menu-0-sort-asc',
      'g-menu-0-sort-desc',
      'g-menu-0-sort-add',
      'g-menu-1-resize',
      'g-menu-1-fit',
      'g-menu-1-reset-width',
      'g-menu-1-reset-all-widths',
      'g-menu-2-pin-left',
    ]);
    await userEvent.click(items()[2]);
    await userEvent.click(items()[7]);

    expect(host.choose.mock.calls).toEqual([
      [{ contributor: 0, id: 'sort-add' }],
      [{ contributor: 2, id: 'pin-left' }],
    ]);
  });

  it('Enter chooses the focused item, not the one a caption shifts it onto', async () => {
    await setUpSeveral();

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

    expect(host.choose.mock.calls).toEqual([
      [{ contributor: 0, id: 'sort-asc' }],
      [{ contributor: 1, id: 'resize' }],
    ]);
  });
});

describe('WjGridMenu', () => {
  it('separates three groups, sort, width and column, with two separators', async () => {
    fixture = TestBed.createComponent(MenuHost);
    host = fixture.componentInstance;
    host.items.set([
      { id: 'sort-asc', label: 'Ascending', kind: 'radio', group: 'sort' },
      ...ITEMS,
      { id: 'hide', label: 'Hide column', kind: 'command', group: 'column' },
      { id: 'columns', label: 'Columns…', kind: 'command', group: 'column' },
    ]);
    await settle();

    const children = Array.from(menu().children, (child) =>
      child.getAttribute('role') === 'separator' ? '|' : child.textContent!.trim(),
    );
    expect(children).toEqual([
      'Ascending',
      '|',
      'Resize',
      'Fit',
      'Reset',
      'Reset all',
      '|',
      'Hide column',
      'Columns…',
    ]);
  });
});

describe('WjGridMenu: keys', () => {
  it('the arrows move through every item, disabled ones too, and wrap', async () => {
    await setUp();

    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(focused()).toBe('Reset');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(focused()).toBe('Resize');
    await userEvent.keyboard('{ArrowUp}');
    expect(focused()).toBe('Reset all');
  });

  it('Home and End go to the first and the last item', async () => {
    await setUp();

    await userEvent.keyboard('{End}');
    expect(focused()).toBe('Reset all');
    await userEvent.keyboard('{Home}');
    expect(focused()).toBe('Resize');
  });

  it('Enter and Space choose; a disabled item and a held key do not', async () => {
    await setUp();

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}{ }');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    keydown({ key: 'Enter', repeat: true });

    expect(host.choose.mock.calls).toEqual([
      [{ contributor: 0, id: 'resize' }],
      [{ contributor: 0, id: 'fit' }],
    ]);
  });

  it('Escape and Alt+ArrowUp close, prevented and kept from the page', async () => {
    await setUp();
    const page = vi.fn();
    document.addEventListener('keydown', page);

    const escape = keydown({ key: 'Escape' });
    const altUp = keydown({ key: 'ArrowUp', altKey: true });
    document.removeEventListener('keydown', page);

    expect(host.closed.mock.calls).toEqual([['escape'], ['escape']]);
    expect(escape.defaultPrevented).toBe(true);
    expect(altUp.defaultPrevented).toBe(true);
    expect(page).not.toHaveBeenCalled();
  });

  it('Tab and Shift+Tab close without being prevented', async () => {
    await setUp();

    const tab = keydown({ key: 'Tab' });
    const back = keydown({ key: 'Tab', shiftKey: true });

    expect(host.closed.mock.calls).toEqual([['tab'], ['tab']]);
    expect(tab.defaultPrevented).toBe(false);
    expect(back.defaultPrevented).toBe(false);
  });

  it('leaves other keys and keys with Ctrl or Meta alone', async () => {
    await setUp();

    expect(keydown({ key: 'a' }).defaultPrevented).toBe(false);
    expect(keydown({ key: 'ArrowDown', ctrlKey: true }).defaultPrevented).toBe(false);
    expect(keydown({ key: 'Escape', metaKey: true }).defaultPrevented).toBe(false);
    expect(focused()).toBe('Resize');
    expect(host.closed).not.toHaveBeenCalled();
  });
});

describe('WjGridMenu: the pointer', () => {
  it('keeps focus on the first item over a resting pointer (#789)', async () => {
    await setUp();
    const move = (index: number, movementX: number, movementY: number) =>
      items()[index].dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, movementX, movementY }),
      );
    expect(document.activeElement).toBe(items()[0]);

    // WebKit sends one after a scroll, though nobody moved the mouse.
    move(1, 0, 0);
    expect(document.activeElement).toBe(items()[0]);

    move(1, 0, 1);
    expect(document.activeElement).toBe(items()[1]);
    move(3, 1, 0);
    expect(document.activeElement).toBe(items()[3]);
  });

  it('a click chooses an enabled item; a disabled one does nothing', async () => {
    await setUp();

    // Playwright refuses to click an aria-disabled element: dispatch it.
    items()[2].click();
    await userEvent.click(items()[1]);

    expect(host.choose.mock.calls).toEqual([[{ contributor: 0, id: 'fit' }]]);
  });

  it('moving over an item focuses it', async () => {
    await setUp();

    await userEvent.hover(items()[3]);

    expect(focused()).toBe('Reset all');
  });

  it('a press on the menu but not on an item keeps focus where it is', async () => {
    await setUp();

    const event = pointerdown(menu());

    expect(event.defaultPrevented).toBe(true);
    expect(pointerdown(items()[1]).defaultPrevented).toBe(false);
    expect(host.closed).not.toHaveBeenCalled();
  });

  it('a press outside closes; a press on the glyph is left to the glyph', async () => {
    await setUp();

    pointerdown(fixture.nativeElement.querySelector('.menu-glyph'));
    expect(host.closed).not.toHaveBeenCalled();

    const event = pointerdown(fixture.nativeElement.querySelector('.outside'));
    expect(host.closed.mock.calls).toEqual([['outside']]);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('WjGridMenu: moves under the menu', () => {
  it('a scroll outside the menu or a new width dismisses it; its own scroll does not', async () => {
    await setUp();

    menu().dispatchEvent(new Event('scroll'));
    expect(host.closed).not.toHaveBeenCalled();

    document.dispatchEvent(new Event('scroll'));
    // The on-screen keyboard changes the height only.
    window.dispatchEvent(new Event('resize'));
    expect(host.closed).toHaveBeenCalledOnce();
    vi.stubGlobal('innerWidth', window.innerWidth - 1);
    window.dispatchEvent(new Event('resize'));
    vi.unstubAllGlobals();
    expect(host.closed.mock.calls).toEqual([['dismiss'], ['dismiss']]);
  });

  it('removes its listeners when it goes', async () => {
    await setUp();
    host.open.set(false);
    await settle();

    document.dispatchEvent(new Event('scroll'));
    pointerdown(fixture.nativeElement.querySelector('.outside'));

    expect(host.closed).not.toHaveBeenCalled();
  });
});

describe('WjGridMenu', () => {
  it('keeps focus on its item when the items change', async () => {
    await setUp();
    await userEvent.keyboard('{End}');

    host.items.set(ITEMS.map((item) => ({ ...item, disabled: item.id === 'reset-all-widths' })));
    await settle();

    expect(focused()).toBe('Reset all');
    expect(document.activeElement!.getAttribute('aria-disabled')).toBe('true');
  });

  it('focuses its first enabled item when the one with the focus goes (#746)', async () => {
    await setUp();
    await userEvent.keyboard('{End}');

    host.items.set(ITEMS.slice(0, 3).map((item, i) => ({ ...item, disabled: i === 0 })));
    await settle();

    expect(focused()).toBe('Fit');
  });
  it('scrolls to the item that gets the focus of one that goes (#746)', async () => {
    const many = Array.from({ length: 60 }, (_, i): MenuItem => ({
      id: `item-${i}`,
      label: `Item ${i}`,
      kind: 'command',
      group: 'app',
    }));
    await setUp();
    host.items.set(many);
    await settle();
    await userEvent.keyboard('{End}');
    // WebKit can scroll to what gets the focus a frame later.
    await vi.waitFor(() => expect(menu().scrollTop).toBeGreaterThan(0));

    host.items.set(many.slice(0, -1));
    await settle();

    expect(focused()).toBe('Item 0');
    await vi.waitFor(() => expect(menu().scrollTop).toBeLessThan(items()[0].offsetHeight));
  });
  it('leaves the focus that the application moved elsewhere (#746)', async () => {
    await setUp();
    const outside = document.querySelector<HTMLElement>('.outside')!;
    outside.focus();

    host.items.set(ITEMS.slice(1));
    await settle();

    expect(document.activeElement).toBe(outside);
  });
});
