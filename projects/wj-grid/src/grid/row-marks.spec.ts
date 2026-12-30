import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellMenu,
  type WjGridCellMenuContext,
  type WjGridCellRange,
  type WjGridColumn,
  type WjGridRowSelection,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  active,
  announcement,
  cell,
  gridElement,
  keydown,
  pointerOn,
  scrollInline,
  settle,
  useGrid,
} from './testing/grid-dom';
import { MOUSE, middle, mouseDown, release } from './testing/mouse';
import { type Person, people } from './testing/people';

/* Marking whole rows from their numbers (#883, D7 and D8). P0 is row 2, its number in column 0. */

const NUMBER: WjGridColumn<Person> = {
  id: 'number',
  header: 'Row number',
  rowNumber: true,
  pinned: 'start',
};
const COLUMNS: readonly WjGridColumn<Person>[] = [
  NUMBER,
  { id: 'name', header: 'Name', field: 'name', width: 10, rowHeader: true },
  { id: 'age', header: 'Age', field: 'age', width: 10 },
  { id: 'city', header: 'City', field: 'city', width: 10, groupable: true },
];

@Component({
  imports: [WjGrid],
  template: `
    <button type="button" id="outside">Outside</button>
    <wj-grid
      ariaLabel="People"
      [cellMenu]="cellMenu()"
      [cellSelection]="on()"
      [cardBelow]="cards() ? 60 : undefined"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [rowGroupFooters]="true"
      [rowId]="rowId"
      [rowSelection]="rowSelection()"
      [rows]="rows()"
      [selectOnClick]="selectOnClick()"
      [style.height.rem]="30"
      [style.width.rem]="width()"
      [(selectedKeys)]="selected"
      (cellRangeChange)="ranges.push($event)"
    />
  `,
})
class RowMarksHost {
  readonly on = signal(true);
  readonly cards = signal(false);
  readonly width = signal(50);
  readonly columns = signal(COLUMNS);
  readonly groupBy = signal<readonly string[]>([]);
  readonly rows = signal<readonly Person[]>(people(8));
  readonly rowId = (row: Person): number => row.id;
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selectOnClick = signal(false);
  readonly selected = signal<readonly unknown[]>([]);
  readonly cellMenu = signal<WjGridCellMenu<Person> | boolean>(false);
  readonly ranges: (WjGridCellRange<Person> | null)[] = [];
}

let host: RowMarksHost;

async function setUp(configure: (h: RowMarksHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(RowMarksHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const number = (ariaRow: number): HTMLElement => cell(ariaRow, 0);

async function pressOn(target: HTMLElement, init: PointerEventInit = {}): Promise<MouseEvent> {
  const down = mouseDown(target, init);
  await release();
  await settle();
  return down;
}

async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const event = keydown(init);
  await settle();
  return event;
}

/** The last range the app got: its rows, and its columns. */
function lastRange(): string | null {
  const range = host.ranges.at(-1);
  return range
    ? `${range.rows.map((row) => row.id).join(' ')} | ${range.columnIds.join(' ')}`
    : null;
}

const ALL = 'name age city';

describe('marking a row by its number (#883, D7)', () => {
  it('marks its data cells, and gives focus to the first', async () => {
    await setUp();
    expect((await pressOn(number(3))).defaultPrevented).toBe(true);
    expect(lastRange()).toBe(`1 | ${ALL}`);
    expect(active()).toBe(cell(3, 1));
    expect(number(3).hasAttribute('data-wj-grid-range')).toBe(false);
  });

  it('goes on with Shift and the arrows', async () => {
    await setUp();
    await pressOn(number(4));
    await press({ key: 'ArrowDown', shiftKey: true });
    expect(lastRange()).toBe(`2 3 | ${ALL}`);
    await press({ key: 'ArrowUp', shiftKey: true });
    await press({ key: 'ArrowUp', shiftKey: true });
    expect(lastRange()).toBe(`1 2 | ${ALL}`);
    await press({ key: 'ArrowRight', shiftKey: true });
    expect(lastRange()).toBe('1 2 | age city');
    await press({ key: 'ArrowLeft', shiftKey: true });
    expect(lastRange()).toBe(`1 2 | ${ALL}`);
  });

  it('goes with Shift from the row pressed before to another one', async () => {
    await setUp();
    await pressOn(number(4));
    await pressOn(number(6), { shiftKey: true });
    expect(lastRange()).toBe(`2 3 4 | ${ALL}`);
    await pressOn(number(2), { shiftKey: true });
    expect(lastRange()).toBe(`0 1 2 | ${ALL}`);
    expect(active()).toBe(cell(2, 1));
  });

  it('goes with Shift from the active cell, a number too', async () => {
    await setUp();
    cell(3, 2).focus();
    await pressOn(number(5), { shiftKey: true });
    expect(lastRange()).toBe(`1 2 3 | ${ALL}`);

    number(7).focus();
    await settle();
    await pressOn(number(6), { shiftKey: true });
    expect(lastRange()).toBe(`4 5 | ${ALL}`);
  });

  it('marks only the row with Shift when nothing was there before', async () => {
    await setUp();
    await pressOn(number(5), { shiftKey: true });
    expect(lastRange()).toBe(`3 | ${ALL}`);
  });

  it('goes with Shift from a row to a data cell', async () => {
    await setUp();
    await pressOn(number(3));
    await pressOn(cell(4, 2), { shiftKey: true });
    expect(lastRange()).toBe('1 2 | age city');
  });

  it('is done by Enter too', async () => {
    await setUp();
    number(3).focus();
    expect((await press({ key: 'Enter' })).defaultPrevented).toBe(true);
    expect(lastRange()).toBe(`1 | ${ALL}`);
    expect(active()).toBe(cell(3, 1));
  });

  it('ends with a press on a data cell', async () => {
    await setUp();
    await pressOn(number(3));
    await pressOn(cell(5, 2));
    expect(host.ranges.at(-1)).toBeNull();
  });

  it('ends with a press of another button, which the browser gets', async () => {
    await setUp();
    for (const button of [1, 3, 4]) {
      await pressOn(number(3));
      const before = host.ranges.length;
      expect((await pressOn(number(5), { button })).defaultPrevented).toBe(false);
      expect(host.ranges.slice(before)).toEqual([null]);
    }
  });

  it('is told as each range is', async () => {
    await setUp();
    await pressOn(number(3));
    await vi.waitFor(() => expect(announcement()).toContain('1 row'));
  });

  it('is copied without the number', async () => {
    await setUp();
    await pressOn(number(3));
    const event = clipboardEvent('copy');
    active().dispatchEvent(event);
    expect(event.clipboardData!.getData('text/plain').trim()).toBe('P1\t1\tC1');
  });

  it('marks every cell with Ctrl+A on a number', async () => {
    await setUp();
    number(3).focus();
    await press({ key: 'a', ctrlKey: true });
    expect(lastRange()).toBe(`0 1 2 3 4 5 6 7 | ${ALL}`);
  });

  it('makes the only data cell of a row active', async () => {
    await setUp((h) => h.columns.set(COLUMNS.slice(0, 2)));
    await pressOn(number(3));
    expect(active()).toBe(cell(3, 1));
    expect(host.ranges).toEqual([]);
    await pressOn(number(5), { shiftKey: true });
    expect(lastRange()).toBe('1 2 3 | name');
  });

  it('marks from the row pressed on, on group rows too', async () => {
    await setUp((h) => h.groupBy.set(['city']));
    // The group C0 is row 2, and P0 the first under it.
    await pressOn(number(2));
    expect(active()).toBe(cell(2, 1));
    await press({ key: 'ArrowDown', shiftKey: true });
    expect(lastRange()).toMatch(/^0 \| /);

    number(2).focus();
    await settle();
    const { length } = gridElement().querySelectorAll('[role=row]');
    await press({ key: 'Enter' });
    expect(gridElement().querySelectorAll('[role=row]').length).not.toBe(length);
  });

  it('goes over the footer of a group, which is no row of the app', async () => {
    await setUp((h) => {
      h.groupBy.set(['city']);
      h.columns.set(COLUMNS.map((one) => (one.id === 'age' ? { ...one, aggregate: 'sum' } : one)));
      h.rows.set(people(2).map((row) => ({ ...row, city: 'C0' })));
    });
    // The group is row 2, P0 and P1 are under it, then the footer.
    const footer = 5;
    expect(cell(footer, 2).textContent!.trim()).toBe('1');
    await pressOn(number(footer));
    expect(active()).toBe(cell(footer, 1));
    expect(lastRange()).toBeNull();

    number(footer).focus();
    await settle();
    await press({ key: 'Enter' });
    expect(active()).toBe(cell(footer, 1));

    await pressOn(number(3));
    await pressOn(number(footer), { shiftKey: true });
    expect(lastRange()).toMatch(/^0 1 \| /);
    expect(active()).toBe(cell(footer, 1));
  });

  it('leaves the grid where it is scrolled', async () => {
    await setUp((h) => {
      h.columns.set(COLUMNS.map((one) => (one.rowNumber ? one : { ...one, width: 30 })));
      h.width.set(40);
    });
    await scrollInline(700);
    const { scrollLeft } = gridElement();
    await pressOn(number(3));
    expect(gridElement().scrollLeft).toBe(scrollLeft);
    expect(active().dataset['col']).toBe('1');
    expect(lastRange()).toBe(`1 | ${ALL}`);
  });

  it('selects the row without cellSelection, when a click does', async () => {
    await setUp((h) => {
      h.on.set(false);
      h.rowSelection.set('multiple');
      h.selectOnClick.set(true);
    });
    await pressOn(number(3));
    number(3).click();
    await settle();
    expect(host.selected()).toEqual([1]);
    expect(host.ranges).toEqual([]);
  });

  it('leaves Space to the selection of rows', async () => {
    await setUp((h) => h.rowSelection.set('multiple'));
    number(3).focus();
    await press({ key: ' ' });
    expect(host.selected()).toEqual([1]);
    expect(host.ranges).toEqual([]);
  });

  it('is not there without cellSelection, nor in cards', async () => {
    await setUp((h) => h.on.set(false));
    expect((await pressOn(number(3))).defaultPrevented).toBe(false);
    expect(active()).toBe(number(3));
    expect((await press({ key: 'Enter' })).defaultPrevented).toBe(false);

    host.on.set(true);
    host.cards.set(true);
    await settle();
    const line = gridElement().querySelector<HTMLElement>('.card-number')!;
    expect((await pressOn(line)).defaultPrevented).toBe(false);
    expect(host.ranges).toEqual([]);
  });
});

describe('the menu on the number of a row (#883, D8)', () => {
  const asked: WjGridCellMenuContext<Person>[] = [];

  beforeEach(() => {
    asked.length = 0;
  });

  async function setUpMenu(configure: (h: RowMarksHost) => void = () => undefined): Promise<void> {
    await setUp((h) => {
      h.cellMenu.set((context) => {
        asked.push(context);
        return [{ label: 'Open', run: () => undefined }];
      });
      configure(h);
    });
  }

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

  const items = (): readonly HTMLElement[] =>
    Array.from(gridElement().querySelectorAll<HTMLElement>('wj-grid-menu [role^=menuitem]'));
  const labels = (): readonly string[] => items().map((one) => one.textContent!.trim());

  async function choose(label: string): Promise<void> {
    const item = items()[labels().indexOf(label)];
    mouseDown(item);
    await release();
    item.click();
    await settle();
    await settle();
  }

  async function close(): Promise<void> {
    await press({ key: 'Escape' });
  }

  it('marks the row first, and is that of its first data cell', async () => {
    await setUpMenu();
    await pressOn(cell(6, 2));
    expect(await rightClick(number(3))).toBe(true);
    expect(lastRange()).toBe(`1 | ${ALL}`);
    expect(asked.at(-1)).toMatchObject({ columnId: 'name', row: { id: 1 } });
    expect(asked.at(-1)!.range!.rows).toHaveLength(1);
    await close();
    expect(active()).toBe(cell(3, 1));
  });

  it('keeps the rows marked around it', async () => {
    await setUpMenu();
    await pressOn(number(3));
    await pressOn(number(5), { shiftKey: true });
    const before = host.ranges.length;
    expect(await rightClick(number(4))).toBe(true);
    expect(host.ranges).toHaveLength(before);
    expect(asked.at(-1)!.row.id).toBe(2);
    expect(asked.at(-1)!.range!.rows).toHaveLength(3);
  });

  it('marks a row whose cells are marked only in part', async () => {
    await setUpMenu();
    await pressOn(cell(3, 1));
    await pressOn(cell(4, 2), { shiftKey: true });
    await rightClick(number(3));
    expect(lastRange()).toBe(`1 | ${ALL}`);
  });

  it('opens by key, on the row', async () => {
    await setUpMenu();
    number(3).focus();
    await press({ key: 'F10', shiftKey: true });
    expect(labels()).toContain('Open');
    expect(lastRange()).toBe(`1 | ${ALL}`);
    expect(labels()).not.toContain('Select up to here');
    await close();
    expect(active()).toBe(cell(3, 1));
  });

  it('marks whole rows up to one, from the row pressed before', async () => {
    await setUpMenu();
    await pressOn(cell(3, 2));
    await rightClick(number(5));
    await choose('Select up to here');
    expect(lastRange()).toBe(`1 2 3 | ${ALL}`);
  });

  it('marks whole rows up to one, from a number that has the focus', async () => {
    await setUpMenu();
    number(3).focus();
    await settle();
    await rightClick(number(5));
    await choose('Select up to here');
    expect(lastRange()).toBe(`1 2 3 | ${ALL}`);
  });

  it('has no rows to mark up to on the row pressed before', async () => {
    await setUpMenu();
    await pressOn(cell(3, 2));
    await rightClick(number(3));
    expect(labels()).toContain('Open');
    expect(labels()).not.toContain('Select up to here');
  });

  it('opens for a finger that stays on it', async () => {
    await setUpMenu();
    await pressOn(number(3));
    const target = number(5);
    const touch = { ...MOUSE, pointerType: 'touch', ...middle(target), button: 0, buttons: 1 };
    pointerOn(target, 'pointerdown', touch);
    await vi.waitFor(() => expect(labels()).toContain('Select up to here'));
    await choose('Select up to here');
    expect(lastRange()).toBe(`1 2 3 | ${ALL}`);
  });

  it('is that of any control column without cellSelection', async () => {
    await setUpMenu((h) => h.on.set(false));
    expect(await rightClick(number(3))).toBe(true);
    expect(asked.at(-1)).toMatchObject({ columnId: 'number', range: null });
    expect(host.ranges).toEqual([]);
  });
});
