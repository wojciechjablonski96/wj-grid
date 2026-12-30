import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellMenu,
  type WjGridCellMenuContext,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridHeaderMenu,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  gridElement,
  keydown,
  pointerOn,
  settle,
  useGrid,
} from './testing/grid-dom';
import { iconIn } from './testing/icons';
import { middle, mouseDown, release } from './testing/mouse';
import { type Person, people } from './testing/people';

/* The menu of a data cell, and the app's items of a header (#278). P0 is row 2. */

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', width: 10 },
  { id: 'age', header: 'Age', field: 'age', width: 10 },
  { id: 'pick', header: 'Pick', rowSelector: true },
];

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <wj-grid
      ariaLabel="People"
      rowSelection="multiple"
      reorderColumns
      [cellSelection]="cellSelection()"
      [cellMenu]="cellMenu()"
      [headerMenu]="headerMenu()"
      [cardBelow]="cards() ? 60 : undefined"
      [dir]="dir()"
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      (cellsChange)="events.push($event)"
    />
  `,
})
class MenuHost {
  readonly asked: WjGridCellMenuContext<Person>[] = [];
  readonly run = vi.fn();
  readonly cellMenu = signal<WjGridCellMenu<Person> | boolean>((context) => {
    this.asked.push(context);
    return [
      { label: 'Open', run: () => this.run('open', document.activeElement) },
      { label: 'Delete', disabled: true, hint: 'Locked', startsGroup: true, run: this.run },
    ];
  });
  readonly headerMenu = signal<WjGridHeaderMenu | undefined>(undefined);
  readonly cards = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly cellSelection = signal(false);
  readonly events: WjGridCellsChange<Person>[] = [];
  readonly columns = signal(COLUMNS);
  readonly rows = signal<readonly Person[]>(people(30));
  readonly rowId = (row: Person): number => row.id;
}

let fixture: ComponentFixture<MenuHost>;
let host: MenuHost;

async function setUp(configure: (h: MenuHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(MenuHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function menu(): HTMLElement | null {
  return gridElement().querySelector<HTMLElement>('wj-grid-menu');
}

function popover(): HTMLElement {
  return menu()!.querySelector<HTMLElement>('[role="menu"]')!;
}

function items(): HTMLElement[] {
  return [...(menu()?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
}

/** The `contextmenu` of a browser; whether the grid took it. */
async function contextMenu(target: Element): Promise<boolean> {
  const at = { ...middle(target), button: 2, bubbles: true, cancelable: true };
  const event = new MouseEvent('contextmenu', at);
  target.dispatchEvent(event);
  await settle();
  return event.defaultPrevented;
}

async function rightClick(target: HTMLElement): Promise<boolean> {
  mouseDown(target, { button: 2, buttons: 2 });
  return contextMenu(target);
}

/** The menu starts at the point, or ends at it where the window has no room. */
function expectMenuAt({ clientX, clientY }: { clientX: number; clientY: number }): void {
  const box = popover().getBoundingClientRect();
  const start = Math.min(clientX, document.documentElement.clientWidth - box.width);
  expect(box.left).toBeCloseTo(start, 0);
  expect(Math.min(Math.abs(box.top - clientY), Math.abs(box.bottom - clientY))).toBeLessThan(6);
}

const TOUCH = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true };

function touch(target: HTMLElement, init: PointerEventInit = {}): void {
  pointerOn(target, 'pointerdown', { ...TOUCH, ...middle(target), button: 0, buttons: 1, ...init });
}

async function hold(ms = 550): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
}

describe('the menu of a cell (#278)', () => {
  it('opens at the pointer with the items of the app', async () => {
    await setUp();
    const target = cell(3, 0);
    expect(await rightClick(target)).toBe(true);
    expect(items().map((item) => item.textContent?.trim())).toEqual([
      expect.stringContaining('Open'),
      expect.stringContaining('Delete'),
    ]);
    expect(items()[1].getAttribute('aria-disabled')).toBe('true');
    expect(menu()!.querySelectorAll('[role="separator"]')).toHaveLength(1);
    expect(document.activeElement).toBe(items()[0]);
    expect(host.asked).toEqual([{ row: host.rows()[1], columnId: 'name', range: null }]);
    expectMenuAt(middle(target));
  });

  it('gives focus back to the cell before the item runs', async () => {
    await setUp();
    await rightClick(cell(3, 1));
    items()[0].click();
    await settle();
    expect(menu()).toBeNull();
    expect(host.run).toHaveBeenCalledExactlyOnceWith('open', cell(3, 1));
    expect(active()).toBe(cell(3, 1));
  });

  it.each([{ key: 'F10', shiftKey: true }, { key: 'ContextMenu' }])(
    'opens under the active cell with $key, and closes with Escape',
    async (init) => {
      await setUp();
      cell(3, 1).focus();
      await settle();
      expect(keydown(init).defaultPrevented).toBe(true);
      await settle();
      const { left, top, bottom } = cell(3, 1).getBoundingClientRect();
      const isBelow = popover().getBoundingClientRect().top >= bottom;
      expectMenuAt({ clientX: left, clientY: isBelow ? bottom : top });
      // The event the browser sends after the key is not for its own menu.
      expect(await contextMenu(menu()!)).toBe(true);
      keydown({ key: 'Escape' });
      await settle();
      expect(menu()).toBeNull();
      expect(active()).toBe(cell(3, 1));
    },
  );

  it('keeps the range, and tells the app of it', async () => {
    await setUp((h) => h.cellSelection.set(true));
    mouseDown(cell(3, 0));
    await settle();
    mouseDown(cell(5, 1), { shiftKey: true });
    await release();
    await rightClick(cell(4, 1));
    const [{ row, range }] = host.asked;
    expect(row).toBe(host.rows()[2]);
    expect(range?.rows).toEqual(host.rows().slice(1, 4));
    expect(gridElement().querySelectorAll('[aria-selected="true"]').length).toBeGreaterThan(0);
  });

  it('leaves the browser its menu without items, off, on cards and on marked text', async () => {
    await setUp((h) => h.cellMenu.set(false));
    expect(await rightClick(cell(3, 0))).toBe(false);
    host.cellMenu.set(() => []);
    await settle();
    expect(await rightClick(cell(3, 0))).toBe(false);
    host.cellMenu.set(() => [{ label: 'Open', run: host.run }]);
    await settle();
    getSelection()!.selectAllChildren(cell(3, 0));
    expect(await rightClick(cell(3, 0))).toBe(false);
    getSelection()!.removeAllRanges();
    host.cards.set(true);
    await settle();
    await settle();
    expect(await rightClick(cell(3, 0))).toBe(false);
    expect(menu()).toBeNull();
  });

  it('opens on the checkbox of a row, but not on a link', async () => {
    await setUp();
    expect(await rightClick(cell(3, 2).querySelector('input')!)).toBe(true);
    keydown({ key: 'Escape' });
    await settle();
    const link = document.createElement('a');
    link.href = '#';
    link.textContent = 'link';
    cell(4, 0).append(link);
    cell(4, 0).focus();
    await settle();
    expect(await rightClick(link)).toBe(false);
  });

  it('closes when its row or its column goes, and stays for a new object of the row', async () => {
    await setUp();
    await rightClick(cell(3, 0));
    host.rows.update((rows) => rows.map((row) => ({ ...row })));
    await settle();
    expect(menu()).not.toBeNull();
    host.rows.update((rows) => rows.filter((row) => row.id !== rows[1].id));
    await settle();
    expect(menu()).toBeNull();
    expect(gridElement().contains(document.activeElement)).toBe(true);
    await rightClick(cell(3, 0));
    host.columns.set(COLUMNS.slice(1));
    await settle();
    expect(menu()).toBeNull();
  });

  it('closes when the range it was opened on ends', async () => {
    await setUp((h) => h.cellSelection.set(true));
    mouseDown(cell(3, 0));
    await settle();
    mouseDown(cell(5, 1), { shiftKey: true });
    await release();
    await rightClick(cell(4, 1));
    host.rows.update((rows) => [rows[0], rows[1], ...people(31).slice(30), ...rows.slice(2)]);
    await settle();
    expect(menu()).toBeNull();
  });

  it('gives focus back before a press outside, so Shift marks from the cell', async () => {
    await setUp((h) => h.cellSelection.set(true));
    await rightClick(cell(3, 0));
    mouseDown(cell(5, 1), { shiftKey: true });
    await release();
    expect(menu()).toBeNull();
    expect(gridElement().querySelectorAll('[role="gridcell"][aria-selected="true"]')).toHaveLength(
      6,
    );
  });

  it('focuses a disabled item when there is no other, and drops marked text', async () => {
    await setUp((h) => h.cellMenu.set(() => [{ label: 'No', disabled: true, run: h.run }]));
    mouseDown(cell(3, 0), { button: 2, buttons: 2 });
    getSelection()!.selectAllChildren(cell(3, 0));
    expect(await contextMenu(cell(3, 0))).toBe(true);
    expect(document.activeElement).toBe(items()[0]);
    expect(getSelection()!.isCollapsed).toBe(true);
    items()[0].click();
    expect(host.run).not.toHaveBeenCalled();
  });

  it('opens on a Ctrl+press of macOS, which starts no drag of the column', async () => {
    await setUp((h) => h.headerMenu.set(() => [{ label: 'About', run: h.run }]));
    mouseDown(cell(1, 0), { ctrlKey: true });
    expect(await contextMenu(cell(1, 0))).toBe(true);
    expect(menu()).not.toBeNull();
  });

  it('leaves an input its own menu, by key too', async () => {
    await setUp();
    const field = document.createElement('input');
    cell(3, 0).append(field);
    await settle();
    field.focus();
    await settle();
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
    );
    expect(await contextMenu(field)).toBe(false);
    expect(menu()).toBeNull();
  });

  it('moves to another cell with a second right click', async () => {
    await setUp();
    await rightClick(cell(3, 0));
    expect(await rightClick(cell(5, 1))).toBe(true);
    expect(host.asked.map(({ columnId }) => columnId)).toEqual(['name', 'age']);
    expect(gridElement().querySelectorAll('wj-grid-menu')).toHaveLength(1);
  });
});

describe('opening and closing the menus (#278)', () => {
  const ABOUT: WjGridHeaderMenu = () => [{ label: 'About', run: () => undefined }];

  it('follows a second right click on the same header, with nothing drawn between', async () => {
    await setUp((h) => h.headerMenu.set(ABOUT));
    await rightClick(cell(1, 0));
    const box = cell(1, 0).getBoundingClientRect();
    const at = { clientX: box.left + 5, clientY: box.top + 5, bubbles: true, cancelable: true };
    mouseDown(cell(1, 0), { ...at, button: 2, buttons: 2 });
    cell(1, 0).dispatchEvent(new MouseEvent('contextmenu', { ...at, button: 2 }));
    await settle();
    expectMenuAt(at);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('closes the menu of a cell when a header opens its own without a press', async () => {
    await setUp((h) => h.headerMenu.set(ABOUT));
    await rightClick(cell(3, 0));
    cell(1, 0).querySelector<HTMLElement>('.menu-glyph')!.click();
    await settle();
    expect(items().map((item) => item.textContent?.trim())).toContain('About');
    keydown({ key: 'Escape' });
    await settle();
    expect(menu()).toBeNull();
  });

  it('leaves the browser its menu on a header without one', async () => {
    await setUp((h) => h.columns.set(COLUMNS.map((column) => ({ ...column, hideable: false }))));
    expect(await rightClick(cell(1, 1))).toBe(false);
  });

  it('gives focus back after Tab, a scroll and a new width', async () => {
    await setUp();
    for (const close of [
      () => keydown({ key: 'Tab' }),
      () => gridElement().dispatchEvent(new Event('scroll')),
      () => {
        vi.stubGlobal('innerWidth', window.innerWidth - 1);
        window.dispatchEvent(new Event('resize'));
      },
    ]) {
      await rightClick(cell(3, 1));
      close();
      await settle();
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(cell(3, 1));
    }
    vi.unstubAllGlobals();
  });

  it('closes when the table turns into cards', async () => {
    await setUp();
    await rightClick(cell(3, 1));
    host.cards.set(true);
    await settle();
    await settle();
    expect(menu()).toBeNull();
  });

  it('starts at the end edge of the cell in RTL', async () => {
    await setUp((h) => h.dir.set('rtl'));
    cell(3, 1).focus();
    await settle();
    keydown({ key: 'ContextMenu' });
    await settle();
    expect(popover().getBoundingClientRect().right).toBeCloseTo(
      cell(3, 1).getBoundingClientRect().right,
      0,
    );
  });
});

describe('a finger held on a cell (#278)', () => {
  it('opens the menu of a header, which does not sort', async () => {
    await setUp((h) => h.columns.set(COLUMNS.map((c) => ({ ...c, sortable: !c.rowSelector }))));
    touch(cell(1, 0));
    await hold();
    expect(menu()).not.toBeNull();
    pointerOn(cell(1, 0), 'pointerup', TOUCH);
    cell(1, 0).click();
    await settle();
    expect(cell(1, 0).getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('lets go when the finger is lifted from a cell that is gone', async () => {
    await setUp();
    touch(cell(3, 0));
    await hold();
    pointerOn(document.body, 'pointerup', TOUCH);
    await hold(20);
    const next = new Event('touchmove', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it('cancels the contextmenu that comes after its own time', async () => {
    await setUp();
    touch(cell(3, 0));
    await hold();
    expect(await contextMenu(cell(3, 0))).toBe(true);
    expect(host.asked).toHaveLength(1);
  });

  it('opens the menu, and lifting it presses nothing', async () => {
    await setUp();
    touch(cell(3, 0));
    await hold();
    expect(menu()).not.toBeNull();
    const pan = new Event('touchmove', { bubbles: true, cancelable: true });
    cell(3, 0).dispatchEvent(pan);
    expect(pan.defaultPrevented).toBe(true);
    const lift = new Event('touchend', { bubbles: true, cancelable: true });
    cell(3, 0).dispatchEvent(lift);
    expect(lift.defaultPrevented).toBe(true);
    const next = new Event('touchend', { bubbles: true, cancelable: true });
    cell(3, 0).dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it('opens it once when the browser sends contextmenu too', async () => {
    await setUp();
    touch(cell(3, 0));
    expect(await contextMenu(cell(3, 0))).toBe(true);
    await hold();
    expect(host.asked).toHaveLength(1);
  });

  it.each<[string, () => void]>([
    [
      'moves',
      () => {
        const { clientX, clientY } = middle(cell(3, 0));
        pointerOn(cell(3, 0), 'pointermove', { ...TOUCH, clientX: clientX + 11, clientY });
      },
    ],
    ['is lifted', () => pointerOn(cell(3, 0), 'pointerup', TOUCH)],
    ['is lost', () => pointerOn(cell(3, 0), 'pointercancel', TOUCH)],
    ['gets a second one', () => touch(cell(4, 0), { pointerId: 8, isPrimary: false })],
    ['scrolls', () => gridElement().dispatchEvent(new Event('scroll'))],
  ])('opens nothing when it %s', async (_, end) => {
    await setUp();
    touch(cell(3, 0));
    end();
    await hold();
    expect(menu()).toBeNull();
  });

  it('is no long press with a pen or a mouse', async () => {
    await setUp();
    touch(cell(3, 0), { pointerType: 'pen' });
    await hold();
    expect(menu()).toBeNull();
  });
});

describe("the app's items in the header menu (#278)", () => {
  it('come last, and open at the pointer', async () => {
    await setUp((h) =>
      h.headerMenu.set((columnId) =>
        columnId === 'age' ? [{ label: 'About ages', run: () => h.run(columnId) }] : [],
      ),
    );
    expect(await rightClick(cell(1, 1))).toBe(true);
    expect(items().at(-1)!.textContent).toContain('About ages');
    expectMenuAt(middle(cell(1, 1)));
    items().at(-1)!.click();
    await settle();
    expect(host.run).toHaveBeenCalledExactlyOnceWith('age');
  });
});

describe("the grid's own items (#278)", () => {
  const EDITABLE: readonly WjGridColumn<Person>[] = [
    COLUMNS[0],
    { ...COLUMNS[1], type: 'number', editable: true },
    COLUMNS[2],
  ];

  let written: ClipboardItem[] = [];
  let read: () => Promise<string>;

  beforeEach(() => {
    written = [];
    read = () => Promise.resolve('7');
    vi.stubGlobal('navigator', {
      clipboard: {
        write: (items: ClipboardItem[]) => {
          written = items;
          return Promise.resolve();
        },
        readText: () => read(),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function setUpCells(configure: (h: MenuHost) => void = () => undefined): Promise<void> {
    await setUp((h) => {
      h.cellSelection.set(true);
      h.cellMenu.set(true);
      h.columns.set(EDITABLE);
      configure(h);
    });
  }

  function labels(): (string | undefined)[] {
    return items().map((item) => item.textContent?.trim());
  }

  async function choose(label: string): Promise<void> {
    // A press on an item is a press in the grid too.
    const item = items()[labels().indexOf(label)];
    mouseDown(item);
    await release();
    item.click();
    await settle();
    await settle();
  }

  it('are only those that can be used', async () => {
    await setUpCells();
    await rightClick(cell(3, 0));
    expect(labels()).toEqual(['Copy', 'Paste']);
    keydown({ key: 'Escape' });
    await settle();
    await rightClick(cell(5, 1));
    expect(labels()).toEqual(['Edit', 'Copy', 'Paste', 'Select up to here']);
    expect(items().map(iconIn)).toEqual(['edit', 'copy', 'paste', 'select']);
    keydown({ key: 'Escape' });
    await settle();
    keydown({ key: 'F10', shiftKey: true });
    await settle();
    expect(labels()).toEqual(['Edit', 'Copy', 'Paste']);
    keydown({ key: 'Escape' });
    host.columns.set(COLUMNS);
    await settle();
    await rightClick(cell(5, 1));
    expect(labels()).toEqual(['Copy']);
  });

  it('are not on a page without a clipboard, nor on the checkboxes', async () => {
    vi.stubGlobal('navigator', {});
    await setUpCells();
    expect(await rightClick(cell(3, 0))).toBe(false);
    expect(await rightClick(cell(3, 2))).toBe(false);
  });

  it('come after those of the app, with a line between', async () => {
    await setUpCells((h) => h.cellMenu.set(() => [{ label: 'copy', run: h.run }]));
    await rightClick(cell(3, 0));
    expect(labels()).toEqual(['copy', 'Copy', 'Paste']);
    expect(menu()!.querySelectorAll('[role="separator"]')).toHaveLength(1);
    await choose('copy');
    expect(host.run).toHaveBeenCalledOnce();
    expect(written).toEqual([]);
  });

  it('mark with a finger, copy both formats and fill down', async () => {
    await setUpCells();
    cell(3, 0).focus();
    await settle();
    touch(cell(5, 1));
    await hold();
    await choose('Select up to here');
    expect(gridElement().querySelectorAll('[role="gridcell"][aria-selected="true"]')).toHaveLength(
      6,
    );
    await rightClick(cell(4, 0));
    expect(labels()).toEqual(['Copy', 'Paste', 'Fill down', 'Select up to here']);
    expect(iconIn(items()[2])).toBe('fill-down');
    await choose('Copy');
    const text = await written[0].getType('text/plain');
    expect(await text.text()).toBe('P1\t1\r\nP2\t2\r\nP3\t3');
    expect(written[0].types).toContain('text/html');
    expect(announcement()).toBe('3 rows, 2 columns copied');
    await rightClick(cell(4, 0));
    await choose('Fill down');
    expect(host.events[0].changes.map(({ value }) => value)).toEqual([1, 1]);
  });

  it('paste the text of the clipboard', async () => {
    await setUpCells();
    await rightClick(cell(3, 1));
    await choose('Paste');
    expect(host.events).toEqual([
      {
        source: 'paste',
        changes: [{ row: host.rows()[1], columnId: 'age', value: 7, previous: expect.any(Number) }],
      },
    ]);
    expect(announcement()).toBe('1 cell pasted');
  });

  it.each<[string, () => void]>([
    ['the user refuses', () => (read = () => Promise.reject(new Error('no')))],
    ['the clipboard is empty', () => (read = () => Promise.resolve(''))],
    [
      'the marked cells change meanwhile',
      () =>
        (read = () => {
          setTimeout(() => cell(5, 0).focus(), 10);
          return new Promise((resolve) => setTimeout(() => resolve('7'), 80));
        }),
    ],
    [
      'the columns change meanwhile',
      () =>
        (read = () => {
          host.columns.set([EDITABLE[1], EDITABLE[0]]);
          return new Promise((resolve) => setTimeout(() => resolve('7'), 80));
        }),
    ],
    [
      'the rows change meanwhile',
      () =>
        (read = () => {
          host.rows.update((rows) => [...rows].reverse());
          return new Promise((resolve) => setTimeout(() => resolve('7'), 50));
        }),
    ],
  ])('paste nothing when %s', async (_, prepare) => {
    await setUpCells();
    prepare();
    await rightClick(cell(3, 1));
    await choose('Paste');
    await vi.waitFor(() => expect(announcement()).toBe('Nothing pasted'));
    expect(host.events).toEqual([]);
  });

  it('paste when only the row objects are new', async () => {
    await setUpCells();
    read = () => {
      host.rows.update((rows) => rows.map((row) => ({ ...row })));
      return new Promise((resolve) => setTimeout(() => resolve('7'), 50));
    };
    await rightClick(cell(3, 1));
    await choose('Paste');
    await vi.waitFor(() => expect(host.events).toHaveLength(1));
    expect(host.events[0].changes[0].row).toBe(host.rows()[1]);
  });

  it('write nothing when the grid is gone by then', async () => {
    await setUpCells();
    let answer: (text: string) => void = () => undefined;
    read = () => new Promise((resolve) => (answer = resolve));
    await rightClick(cell(3, 1));
    await choose('Paste');
    fixture.destroy();
    answer('7');
    await hold(20);
    expect(host.events).toEqual([]);
  });

  it('say when the browser refuses a copy', async () => {
    await setUpCells();
    vi.stubGlobal('navigator', { clipboard: { write: () => Promise.reject(new Error('no')) } });
    await rightClick(cell(3, 1));
    await choose('Copy');
    expect(announcement()).toBe('Could not copy');
  });
});
