import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * The header menu in the grid (docs/designs/wj-grid-265-header-menu.md): its openers, its
 * commands, every way it closes and where focus goes, ARIA on the headers, and touch. The menu
 * on its own is in header-menu/wj-grid-header-menu.spec.ts. Name sorts and is 10 rem, Age only
 * resizes and is 8 rem; Joined neither sorts nor resizes, so it has no menu; City sorts and hides
 * below 30 rem.
 */

interface Person {
  id: number;
  name: string;
  age: number;
  joined: Date;
  city: string;
}

const T = WJ_GRID_EN.texts;

const PEOPLE: Person[] = [
  { id: 0, name: 'Carla', age: 30, joined: new Date(2020, 0, 1), city: 'Roma' },
  { id: 1, name: 'anna', age: 25, joined: new Date(2021, 5, 1), city: 'Milano' },
  { id: 2, name: 'Bruno', age: 30, joined: new Date(2019, 2, 1), city: 'Bari' },
];

@Component({
  imports: [WjGrid],
  template: `
    <button type="button" class="before">Before</button>
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width]="width()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [loading]="loading()"
      [error]="error()"
      [(sort)]="sort"
      [widths]="widths()"
      (widthsChange)="widthsChange($event)"
    />
    <button type="button" class="after">After</button>
  `,
})
class MenuHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      sortable: true,
      resizable: true,
      width: 10,
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', resizable: true, width: 8 },
    { id: 'joined', header: 'Joined', field: 'joined', type: 'date' },
    { id: 'city', header: 'City', field: 'city', sortable: true, resizable: true, hideBelow: 30 },
  ]);
  readonly rows = signal<readonly Person[]>(PEOPLE);
  readonly rowId = (row: Person): number => row.id;
  readonly width = signal('50rem');
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly widthsChange = vi.fn((widths: Readonly<Record<string, number>>) =>
    this.widths.set(widths),
  );
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<MenuHost>;
let host: MenuHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: MenuHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(MenuHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = fixture.nativeElement.querySelector('wj-grid');
}

function headerCell(name: string): HTMLElement {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role=columnheader]')).find(
    (h) => h.textContent!.trim() === name,
  )!;
}

function bodyCell(col: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`[aria-rowindex="2"] [data-col="${col}"]`)!;
}

function glyph(name: string): HTMLElement {
  return headerCell(name).querySelector<HTMLElement>('.menu-glyph')!;
}

function menu(): HTMLElement | null {
  return grid.querySelector<HTMLElement>('[role=menu]');
}

/** A menu item, plain or radio, by its label. */
function item(label: string): HTMLElement {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role^=menuitem]')).find(
    (i) => i.textContent!.trim() === label,
  )!;
}

function itemLabels(): string[] {
  return Array.from(grid.querySelectorAll('[role^=menuitem]')).map((i) => i.textContent!.trim());
}

function caption(): string | undefined {
  return grid.querySelector('[role=menu] .caption')?.textContent!.trim();
}

function focusedText(): string {
  return document.activeElement!.textContent!.trim();
}

function announcement(): string {
  return grid.querySelector('[aria-live="polite"][aria-atomic="true"]')!.textContent!.trim();
}

function inMode(): boolean {
  return grid.querySelector('.header')!.classList.contains('resize-mode');
}

function description(header: HTMLElement): string {
  return header
    .getAttribute('aria-describedby')!
    .split(' ')
    .map((id) => grid.querySelector(`[id="${id}"]`)!.textContent!.trim())
    .join(' | ');
}

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await settle();
}

const altDown = (): Promise<void> => press('{Alt>}{ArrowDown}{/Alt}');

/** A keydown on the focused element, for keys `userEvent` cannot type or the browser keeps. */
async function keydown(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  document.activeElement!.dispatchEvent(event);
  await settle();
  return event;
}

/** Focuses a header by keyboard, from the first data cell, without clicking it. */
async function focusHeader(col: number): Promise<void> {
  await userEvent.click(bodyCell(0));
  await userEvent.keyboard('{ArrowUp}');
  for (let i = 0; i < col; i++) {
    await userEvent.keyboard('{ArrowRight}');
  }
  await settle();
}

/** Opens a header's menu by keyboard. */
async function openByKey(col: number): Promise<void> {
  await focusHeader(col);
  await altDown();
}

function pointer(target: Element, type: string, init: PointerEventInit = {}): void {
  const rect = target.getBoundingClientRect();
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      isPrimary: true,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      ...init,
    }),
  );
}

/** A finger tap: the pointer events, then the click the browser sends. */
async function tap(target: Element): Promise<void> {
  pointer(target, 'pointerdown', { pointerType: 'touch' });
  pointer(target, 'pointerup', { pointerType: 'touch' });
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
}

describe('WjGrid header menu', () => {
  it('CUJ 1: the mouse opens the menu from the glyph and resets a width', async () => {
    await setUp((h) => h.widths.set({ name: 14 }));

    await userEvent.click(glyph('Name'));
    await settle();
    expect(menu()).not.toBeNull();
    expect(focusedText()).toBe(T.menuSortAscending);
    expect(host.sort()).toEqual([]);

    await userEvent.click(item(T.menuResetWidth));
    await settle();

    expect(menu()).toBeNull();
    expect(host.widths()).toEqual({});
    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(headerCell('Name'));
    await expect.poll(announcement).toBe(T.widthReset('Name'));
  });

  it('CUJ 2: a finger taps the glyph and fits the column', async () => {
    await setUp();

    await tap(glyph('Age'));
    expect(grid.classList).toContain('wj-grid-touch');
    await tap(item(T.menuFit));

    expect(menu()).toBeNull();
    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(Object.keys(host.widths())).toEqual(['age']);
    expect(document.activeElement).toBe(headerCell('Age'));
  });

  it('CUJ 3: Resize enters resize mode on the header, announced at once', async () => {
    await setUp();
    await openByKey(1);

    await press('{Enter}');

    expect(menu()).toBeNull();
    expect(inMode()).toBe(true);
    expect(document.activeElement).toBe(headerCell('Age'));
    expect(announcement()).toContain(T.resizeStarted('Age'));
  });

  it('CUJ 4: the keyboard opens a named menu with the resets unavailable', async () => {
    await setUp();
    await openByKey(1);

    expect(menu()!.getAttribute('aria-label')).toBe(T.menuLabel('Age'));
    expect(focusedText()).toBe(T.menuResize);
    expect(item(T.menuResetWidth).getAttribute('aria-disabled')).toBe('true');
    expect(item(T.menuResetAllWidths).getAttribute('aria-disabled')).toBe('true');

    await press('{Escape}');

    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(headerCell('Age'));
  });

  describe('openers (§ 3)', () => {
    for (const [name, init] of [
      ['Alt+ArrowDown', { key: 'ArrowDown', altKey: true }],
      ['Shift+F10', { key: 'F10', shiftKey: true }],
      ['ContextMenu', { key: 'ContextMenu' }],
    ] as const) {
      it(`${name} on a header with a menu opens it, prevented`, async () => {
        await setUp();
        await focusHeader(1);

        const event = await keydown(init);

        expect(event.defaultPrevented).toBe(true);
        expect(menu()!.getAttribute('aria-label')).toBe(T.menuLabel('Age'));
      });
    }

    it('ignores a held opener and other modifiers', async () => {
      await setUp();
      await focusHeader(1);

      await keydown({ key: 'ArrowDown', altKey: true, repeat: true });
      await keydown({ key: 'ArrowDown', altKey: true, ctrlKey: true });
      await keydown({ key: 'F10', shiftKey: true, altKey: true });

      expect(menu()).toBeNull();
    });

    it('does not open on a header without a menu, or in resize mode', async () => {
      await setUp();
      await openByKey(2);
      expect(menu()).toBeNull();

      await focusHeader(0);
      await press('{Control>}{Enter}{/Control}');
      await altDown();
      expect(menu()).toBeNull();
      expect(inMode()).toBe(true);
    });

    it('the glyph toggles the menu and never sorts', async () => {
      await setUp();

      await userEvent.click(glyph('Name'));
      await settle();
      expect(menu()).not.toBeNull();

      await userEvent.click(glyph('Name'));
      await settle();
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(headerCell('Name'));
      expect(host.sort()).toEqual([]);
    });

    it('opens while the grid is loading and after an error (D4)', async () => {
      await setUp((h) => h.loading.set(true));
      await userEvent.click(glyph('Name'));
      await settle();
      expect(menu()).not.toBeNull();

      host.loading.set(false);
      host.error.set(true);
      await settle();
      expect(menu()).not.toBeNull();
    });

    it('keeps the browser menu from opening over it after Shift+F10', async () => {
      await setUp();
      await focusHeader(0);
      await keydown({ key: 'F10', shiftKey: true });

      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
    });

    it('leaves the browser menu alone when no menu is open', async () => {
      await setUp();

      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      bodyCell(0).dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe('closing (§ 5)', () => {
    it('Alt+ArrowUp closes and focuses the header', async () => {
      await setUp();
      await openByKey(1);

      await press('{Alt>}{ArrowUp}{/Alt}');

      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(headerCell('Age'));
    });

    it('Tab closes and moves focus past the grid; Shift+Tab before it', async () => {
      await setUp();
      await openByKey(1);
      await press('{Tab}');
      expect(menu()).toBeNull();
      expect(document.activeElement!.className).toBe('after');

      await openByKey(1);
      await press('{Shift>}{Tab}{/Shift}');
      expect(menu()).toBeNull();
      expect(document.activeElement!.className).toBe('before');
    });

    it('a press elsewhere closes it and focus goes where it was pressed', async () => {
      await setUp();
      await openByKey(1);

      await userEvent.click(fixture.nativeElement.querySelector('.after'));
      await settle();

      expect(menu()).toBeNull();
      expect(document.activeElement!.className).toBe('after');
    });

    it("another header's glyph opens that header's menu", async () => {
      await setUp();
      await openByKey(0);

      await userEvent.click(glyph('Age'));
      await settle();

      expect(menu()!.getAttribute('aria-label')).toBe(T.menuLabel('Age'));
      expect(focusedText()).toBe(T.menuResize);
    });

    it('a scroll of the grid or the page, or a resize, closes it onto the header', async () => {
      await setUp();
      for (const move of [
        () => grid.dispatchEvent(new Event('scroll')),
        () => document.dispatchEvent(new Event('scroll')),
        () => window.dispatchEvent(new Event('resize')),
      ]) {
        await openByKey(1);
        move();
        await settle();

        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(headerCell('Age'));
      }
    });

    it('a scroll inside the menu keeps it open', async () => {
      await setUp();
      await openByKey(1);

      menu()!.dispatchEvent(new Event('scroll'));
      await settle();

      expect(menu()).not.toBeNull();
    });

    it('closes onto the active cell when its column hides', async () => {
      await setUp();
      await openByKey(3);

      host.width.set('25rem');
      await settle();

      expect(menu()).toBeNull();
      expect(grid.contains(document.activeElement)).toBe(true);
      expect(document.activeElement!.getAttribute('role')).toBe('columnheader');
    });

    it('closes onto the header when its column stops resizing', async () => {
      await setUp();
      await openByKey(1);

      host.columns.update((cs) => cs.map((c) => (c.id === 'age' ? { ...c, resizable: false } : c)));
      await settle();

      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(headerCell('Age'));
    });

    it('stays open, with focus on its item, as rows, sort and widths change (D4)', async () => {
      await setUp();
      await openByKey(1);
      await press('{End}');

      host.rows.set(PEOPLE.slice(1));
      host.sort.set([{ columnId: 'name', direction: 'desc' }]);
      host.widths.set({ age: 12 });
      await settle();

      expect(menu()).not.toBeNull();
      expect(focusedText()).toBe(T.menuResetAllWidths);
      expect(item(T.menuResetWidth).hasAttribute('aria-disabled')).toBe(false);
    });
  });

  describe('commands (§ 6)', () => {
    it('Fit to content gives the width End gives in resize mode (Goal 8)', async () => {
      await setUp();
      await openByKey(0);
      // Sort ascending, Sort descending, Resize, Fit to content.
      await press('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
      const fitted = host.widths()['name'];
      expect(fitted).toBeGreaterThan(0);
      await expect.poll(announcement).toContain('fitted');

      await setUp();
      await focusHeader(0);
      await press('{Control>}{Enter}{/Control}');
      await press('{End}');
      await press('{Enter}');

      expect(host.widths()['name']).toBe(fitted);
    });

    it('Reset all removes every declared resizable entry, hidden ones too, in one write (D12)', async () => {
      await setUp((h) => {
        h.width.set('25rem');
        h.widths.set({ name: 12, city: 9, joined: 7, gone: 3 });
      });
      await openByKey(1);

      await press('{End}{Enter}');

      expect(host.widthsChange).toHaveBeenCalledTimes(1);
      expect(host.widths()).toEqual({ joined: 7, gone: 3 });
      expect(document.activeElement).toBe(headerCell('Age'));
      await expect.poll(announcement).toBe(T.widthsReset);
    });
  });

  describe('sort items (§ 6, D13, D14)', () => {
    it('CUJ 6: Sort descending on the second key keeps its place, announced as a header sort', async () => {
      await setUp((h) =>
        h.sort.set([
          { columnId: 'city', direction: 'asc' },
          { columnId: 'name', direction: 'asc' },
        ]),
      );
      await openByKey(0);

      expect(caption()).toBe('Sorted by City, ascending, then by Name, ascending');
      expect(itemLabels().slice(0, 3)).toEqual([
        T.menuSortAscending,
        T.menuSortDescending,
        T.menuRemoveFromSort,
      ]);
      expect(item(T.menuSortAscending).getAttribute('aria-checked')).toBe('true');
      expect(item(T.menuSortDescending).getAttribute('aria-checked')).toBe('false');

      await press('{ArrowDown}{Enter}');

      expect(menu()).toBeNull();
      expect(host.sort()).toEqual([
        { columnId: 'city', direction: 'asc' },
        { columnId: 'name', direction: 'desc' },
      ]);
      expect(document.activeElement).toBe(headerCell('Name'));
      await expect.poll(announcement).toBe('Sorted by City, ascending, then by Name, descending');
    });

    it('Sort ascending on a column that is not a key sorts by it alone', async () => {
      await setUp((h) => h.sort.set([{ columnId: 'city', direction: 'desc' }]));
      await openByKey(0);

      await press('{Enter}');

      expect(host.sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
      await expect.poll(announcement).toBe('Sorted by Name, ascending');
    });

    it('CUJ 7: Add to sort appends a key, Remove from sort takes it out', async () => {
      await setUp((h) => h.sort.set([{ columnId: 'city', direction: 'asc' }]));
      await tap(glyph('Name'));
      expect(itemLabels()).toContain(T.menuAddToSort);
      expect(itemLabels()).not.toContain(T.menuRemoveFromSort);

      await tap(item(T.menuAddToSort));

      expect(host.sort()).toEqual([
        { columnId: 'city', direction: 'asc' },
        { columnId: 'name', direction: 'asc' },
      ]);
      await expect.poll(announcement).toBe('Sorted by City, ascending, then by Name, ascending');

      await tap(glyph('Name'));
      await tap(item(T.menuRemoveFromSort));

      expect(host.sort()).toEqual([{ columnId: 'city', direction: 'asc' }]);
      await expect.poll(announcement).toBe('Sorted by City, ascending');
    });

    it('offers neither Add nor Remove, and shows Not sorted, when nothing is sorted', async () => {
      await setUp();
      await openByKey(0);

      expect(caption()).toBe(T.notSorted);
      expect(itemLabels()).not.toContain(T.menuAddToSort);
      expect(itemLabels()).not.toContain(T.menuRemoveFromSort);
    });

    it('a checked radio changes nothing, closes the menu and announces nothing', async () => {
      await setUp((h) => h.sort.set([{ columnId: 'name', direction: 'asc' }]));
      await openByKey(0);

      await press('{Enter}');
      await new Promise((resolve) => setTimeout(resolve, 400));

      expect(menu()).toBeNull();
      expect(host.sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
      expect(announcement()).toBe('');
    });

    it('the caption names a key on a hidden column, and describes the radios', async () => {
      await setUp((h) => {
        h.width.set('25rem');
        h.sort.set([{ columnId: 'city', direction: 'desc' }]);
      });
      expect(headerCell('City')).toBeUndefined();
      await openByKey(0);

      expect(caption()).toBe('Sorted by City, descending');
      const id = grid.querySelector('[role=menu] .caption')!.id;
      expect(item(T.menuSortAscending).getAttribute('aria-describedby')).toBe(id);
      expect(item(T.menuSortDescending).getAttribute('aria-describedby')).toBe(id);
      expect(item(T.menuAddToSort).hasAttribute('aria-describedby')).toBe(false);
    });

    it('updates its items and caption in place when the app changes the sort', async () => {
      await setUp();
      await openByKey(0);

      host.sort.set([{ columnId: 'name', direction: 'desc' }]);
      await settle();

      expect(menu()).not.toBeNull();
      expect(caption()).toBe('Sorted by Name, descending');
      expect(item(T.menuSortDescending).getAttribute('aria-checked')).toBe('true');
      expect(itemLabels()).toContain(T.menuRemoveFromSort);
    });
  });

  it('holds the tooltip back while the menu is open', async () => {
    const long = 'A header far too long for its column';
    await setUp((h) =>
      h.columns.update((cs) =>
        cs.map((c) => (c.id === 'name' ? { ...c, header: long, width: 5 } : c)),
      ),
    );
    const tooltip = (): HTMLElement => grid.querySelector<HTMLElement>('.tooltip')!;
    await focusHeader(0);
    expect(tooltip().matches(':popover-open')).toBe(true);

    await altDown();
    expect(tooltip().matches(':popover-open')).toBe(false);

    await userEvent.hover(headerCell('Age'));
    await settle();
    expect(tooltip().matches(':popover-open')).toBe(false);
  });

  describe('ARIA on the headers (§ 9)', () => {
    it('only a header with a menu has a popup, its keys and the hint', async () => {
      await setUp();

      const name = headerCell('Name');
      expect(name.getAttribute('aria-haspopup')).toBe('menu');
      expect(name.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowDown Shift+F10');
      expect(description(name)).toContain(T.menuHint);
      expect(glyph('Name').getAttribute('aria-hidden')).toBe('true');

      const joined = headerCell('Joined');
      expect(joined.hasAttribute('aria-haspopup')).toBe(false);
      expect(joined.hasAttribute('aria-keyshortcuts')).toBe(false);
      expect(joined.querySelector('.menu-glyph')).toBeNull();
      expect(joined.hasAttribute('aria-describedby')).toBe(false);
    });
  });

  describe('touch (D6)', () => {
    it('leaves the same end padding for the glyph with a mouse and a finger', async () => {
      await setUp();
      const padding = (): string => getComputedStyle(headerCell('Name')).paddingInlineEnd;
      expect(padding()).toBe('32px');

      pointer(bodyCell(1), 'pointerdown', { pointerType: 'touch' });
      await settle();

      expect(grid.classList).toContain('wj-grid-touch');
      expect(padding()).toBe('32px');
    });

    it('gives the glyph a 48 px hit area and takes presses off the handle after a finger', async () => {
      await setUp();
      const handle = headerCell('Name').querySelector('.resize-handle')!;
      expect(getComputedStyle(handle).pointerEvents).not.toBe('none');

      pointer(bodyCell(1), 'pointerdown', { pointerType: 'touch' });
      await settle();

      // The 24 px glyph grows by 12 px on every side: 48 px.
      expect(glyph('Name').getBoundingClientRect().height).toBe(24);
      const hit = getComputedStyle(glyph('Name'), '::before');
      expect(hit.position).toBe('absolute');
      expect([hit.top, hit.right, hit.bottom, hit.left]).toEqual([
        '-12px',
        '-12px',
        '-12px',
        '-12px',
      ]);
      expect(getComputedStyle(handle).pointerEvents).toBe('none');
    });

    it('gives the items 48 px after a finger', async () => {
      await setUp();
      await tap(glyph('Name'));

      expect(item(T.menuResize).getBoundingClientRect().height).toBe(48);
    });
  });
});
