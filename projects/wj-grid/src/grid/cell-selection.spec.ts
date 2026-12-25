import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  WjGrid,
  type WjGridCellRange,
  type WjGridColumn,
  type WjGridRowSelection,
  type WjGridSortKey,
} from '@wojciechjablonski/grid';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  keydown,
  pointerOn,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* Marking cells by keyboard and mouse (#276). Row 1 is the header, so P0 is row 2. */

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', width: 10, rowHeader: true },
  { id: 'pick', header: 'Select', rowSelector: true },
  { id: 'age', header: 'Age', field: 'age', width: 10, sortable: true },
  { id: 'city', header: 'City', field: 'city', width: 10 },
];

@Component({
  imports: [WjGrid],
  template: `
    <div [dir]="dir()">
      <button type="button" id="outside">Outside</button>
      <wj-grid
        ariaLabel="People"
        [cellSelection]="on()"
        [style.height.rem]="height()"
        [style.width.rem]="width()"
        [cardBelow]="cards() ? 60 : undefined"
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [error]="error()"
        [pinnedBottomRows]="totals()"
        [rowSelection]="rowSelection()"
        [selectOnClick]="selectOnClick()"
        [(selectedKeys)]="selected"
        [(sort)]="sort"
        (cellRangeChange)="ranges.push($event)"
      />
    </div>
  `,
})
class CellsHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly on = signal(true);
  readonly height = signal(30);
  readonly width = signal(50);
  readonly cards = signal(false);
  readonly error = signal(false);
  readonly columns = signal(COLUMNS);
  readonly rows = signal<readonly Person[]>(people(8));
  readonly rowId = (row: Person): number => row.id;
  readonly totals = signal<readonly Person[]>([]);
  readonly rowSelection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selectOnClick = signal(false);
  readonly selected = signal<readonly unknown[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly ranges: (WjGridCellRange<Person> | null)[] = [];
}

let fixture: ComponentFixture<CellsHost>;
let host: CellsHost;

async function setUp(configure: (h: CellsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(CellsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const event = keydown(init);
  await settle();
  return event;
}

const shift = (key: string, more: KeyboardEventInit = {}): Promise<KeyboardEvent> =>
  press({ key, shiftKey: true, ...more });

/** The marked cells as the DOM has them: "row,column", the row counted from the first data row. */
function marked(): string[] {
  const top = Number(cell(2, 0).dataset['row']);
  return [...gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-range]')].map(
    (one) => `${Number(one.dataset['row']) - top},${one.dataset['col']}`,
  );
}

/** The last range the app got, in short. */
function lastRange(): string | null {
  const range = host.ranges.at(-1);
  return range
    ? `${range.rows.map((row) => row.id).join(' ')} | ${range.columnIds.join(' ')}`
    : null;
}

async function focusOn(ariaRow: number, column: number): Promise<void> {
  cell(ariaRow, column).focus();
  await settle();
}

/** The grid with the owners the template reads. */
function grid(): {
  readonly marking: { range(): unknown };
  readonly focus: { active(): unknown };
} {
  return fixture.debugElement.query(By.directive(WjGrid)).componentInstance;
}

function gridHost(): HTMLElement {
  return gridElement().closest('wj-grid')!;
}

function middle(element: Element): { clientX: number; clientY: number } {
  const box = element.getBoundingClientRect();
  return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
}

const MOUSE = { pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true };

/** A press as the browser sends it: the pointer event, the mouse event, then focus. */
function mouseDown(target: HTMLElement, init: PointerEventInit = {}): MouseEvent {
  const at = { ...MOUSE, ...middle(target), button: 0, buttons: 1, ...init };
  pointerOn(target, 'pointerdown', at);
  const down = new MouseEvent('mousedown', { ...at, cancelable: true });
  target.dispatchEvent(down);
  if (!down.defaultPrevented) {
    target.focus({ preventScroll: true });
  }
  return down;
}

async function moveTo(point: { clientX: number; clientY: number }, buttons = 1): Promise<void> {
  pointerOn(document.body, 'pointermove', { ...MOUSE, ...point, buttons });
  await frames(2);
  await settle();
}

async function release(): Promise<void> {
  pointerOn(document.body, 'pointerup', { ...MOUSE, buttons: 0 });
  await settle();
}

describe('cell selection by keyboard (#276, D3)', () => {
  it('marks nothing without the input, and Shift+arrow stays reserved', async () => {
    await setUp((h) => h.on.set(false));
    await focusOn(2, 0);
    expect((await shift('ArrowDown')).defaultPrevented).toBe(true);
    expect(marked()).toEqual([]);
    expect(cell(2, 0).hasAttribute('aria-selected')).toBe(false);
    expect(gridElement().querySelector('[aria-multiselectable]')).toBeNull();
  });

  it('extends and shrinks with Shift+arrows, over the checkboxes', async () => {
    await setUp((h) => h.rowSelection.set('single'));
    await focusOn(3, 0);
    await shift('ArrowRight');
    expect(active()).toBe(cell(3, 2));
    expect(lastRange()).toBe('1 | name age');
    await shift('ArrowDown');
    expect(lastRange()).toBe('1 2 | name age');
    expect(cell(3, 0).getAttribute('data-wj-grid-range')).toBe('top start');
    expect(cell(4, 2).getAttribute('data-wj-grid-range')).toBe('bottom end');
    expect(cell(4, 2).getAttribute('aria-selected')).toBe('true');
    expect(cell(5, 2).getAttribute('aria-selected')).toBe('false');
    expect(cell(4, 1).hasAttribute('aria-selected')).toBe(false);
    await shift('ArrowUp');
    await shift('ArrowLeft');
    expect(lastRange()).toBeNull();
    expect(host.ranges).toHaveLength(4);
    expect(marked()).toEqual([]);
  });

  it('goes to the edges with Shift+Home, End and the Page and Ctrl keys, inside the data', async () => {
    await setUp((h) => h.totals.set([{ id: 99, name: 'Total', age: 0, city: '' }]));
    await focusOn(4, 1);
    await shift('End');
    expect(lastRange()).toBe('2 | age city');
    await shift('Home');
    expect(lastRange()).toBe('2 | name age');
    await shift('End', { ctrlKey: true });
    expect(lastRange()).toBe('2 3 4 5 6 7 | age city');
    await shift('Home', { ctrlKey: true });
    expect(lastRange()).toBe('0 1 2 | name age');
    await shift('PageDown');
    expect(lastRange()).toBe('2 3 4 5 6 7 | name age');
    const events = host.ranges.length;
    expect((await shift('ArrowDown')).defaultPrevented).toBe(true);
    expect(host.ranges).toHaveLength(events);
  });

  it('turns left and right around in RTL', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await focusOn(2, 0);
    await shift('ArrowLeft');
    expect(lastRange()).toBe('0 | name age');
  });

  it('marks the page with Ctrl+A without scrolling, and Escape ends it', async () => {
    await setUp((h) => {
      h.rows.set(people(100));
      h.height.set(15);
    });
    await focusOn(3, 1);
    await press({ key: 'a', ctrlKey: true });
    expect(host.ranges.at(-1)!.rows).toHaveLength(100);
    expect(gridElement().scrollTop).toBe(0);
    expect((await press({ key: 'Escape' })).defaultPrevented).toBe(true);
    expect(host.ranges.at(-1)).toBeNull();
    expect((await press({ key: 'Escape' })).defaultPrevented).toBe(false);
  });

  it('takes Ctrl+A on a header and a pinned row, and marks nothing', async () => {
    await setUp((h) => h.totals.set([{ id: 99, name: 'Total', age: 0, city: '' }]));
    for (const row of [1, 10]) {
      await focusOn(row, 0);
      expect((await press({ key: 'a', ctrlKey: true })).defaultPrevented).toBe(true);
    }
    expect(host.ranges).toEqual([]);
  });

  it('announces the size after a pause, and nothing when the range is gone by then', async () => {
    await setUp();
    await focusOn(2, 0);
    fakeDelays();
    keydown({ key: 'ArrowDown', shiftKey: true });
    await elapse();
    expect(announcement()).toBe('2 rows, 1 column selected');
    keydown({ key: 'ArrowDown', shiftKey: true });
    keydown({ key: 'ArrowDown' });
    await elapse();
    expect(announcement()).toBe('');
  });
});

describe('how a range ends (#276, D2)', () => {
  async function withRange(configure?: (h: CellsHost) => void): Promise<void> {
    await setUp(configure);
    await focusOn(3, 0);
    await shift('ArrowDown');
    expect(lastRange()).toBe('1 2 | name');
  }

  it('ends on a plain arrow, for good', async () => {
    await withRange();
    await press({ key: 'ArrowRight' });
    expect(host.ranges.at(-1)).toBeNull();
    await press({ key: 'ArrowLeft' });
    expect(marked()).toEqual([]);
  });

  it('ends on a sort, and does not come back with the old order', async () => {
    await withRange();
    host.sort.set([{ columnId: 'age', direction: 'desc' }]);
    await settle();
    host.sort.set([]);
    await settle();
    expect(marked()).toEqual([]);
    expect(host.ranges).toHaveLength(2);
  });

  it('stays with new row objects of the same keys, and gives the app the new ones', async () => {
    await withRange();
    host.rows.update((rows) => rows.map((row) => ({ ...row, age: 50 })));
    await settle();
    expect(marked()).toEqual(['1,0', '2,0']);
    expect(host.ranges.at(-1)!.rows[0].age).toBe(50);
  });

  it.each([
    ['cards', (h: CellsHost) => h.cards.set(true)],
    ['an error', (h: CellsHost) => h.error.set(true)],
    ['the input turned off', (h: CellsHost) => h.on.set(false)],
    ['another column', (h: CellsHost) => h.columns.set(COLUMNS.slice(0, 3))],
  ])('ends with %s', async (_name, change) => {
    await withRange();
    change(host);
    await settle();
    expect(host.ranges.at(-1)).toBeNull();
    expect(gridElement().querySelector('[data-wj-grid-range]')).toBeNull();
  });

  it('ends on a press on the active cell, not on one with the secondary button', async () => {
    await withRange();
    const secondary = mouseDown(cell(3, 0), { button: 2, buttons: 2 });
    await settle();
    expect(secondary.defaultPrevented).toBe(true);
    expect(marked()).toHaveLength(2);
    mouseDown(cell(4, 0));
    await settle();
    expect(host.ranges.at(-1)).toBeNull();
  });
});

describe('marking with the mouse (#276, D4)', () => {
  it('drags over cells, back over the first one, and tells the app once', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 1)));
    expect(marked()).toHaveLength(6);
    expect(gridHost().classList.contains('wj-grid-marking')).toBe(true);
    await moveTo(middle(cell(3, 0)));
    expect(marked()).toEqual([]);
    await moveTo(middle(cell(2, 2)));
    expect(host.ranges).toEqual([]);
    await release();
    expect(lastRange()).toBe('0 1 | name age city');
    expect(active()).toBe(cell(2, 2));
    expect(host.ranges).toHaveLength(1);
  });

  it('leaves the text of one cell to the browser', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    const { clientX, clientY } = middle(cell(3, 0));
    await moveTo({ clientX: clientX + 20, clientY });
    expect(gridHost().classList.contains('wj-grid-marking')).toBe(false);
    await release();
    expect(host.ranges).toEqual([]);
  });

  it('forgets a press whose button went up out of sight', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 0)), 0);
    await moveTo(middle(cell(6, 0)));
    expect(marked()).toEqual([]);
  });

  it('goes back to the pressed cell on Escape', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 1)));
    await press({ key: 'Escape' });
    await moveTo(middle(cell(6, 1)));
    await release();
    expect(host.ranges).toEqual([]);
    expect(active()).toBe(cell(3, 0));
  });

  it('ends with the rows it was over', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 1)));
    host.rows.set(people(4));
    await settle();
    await moveTo(middle(cell(4, 1)));
    expect(marked()).toEqual([]);
    expect(host.ranges).toEqual([]);
  });

  it('extends with Shift+press, from the active cell only while the grid has focus', async () => {
    await setUp();
    document.getElementById('outside')!.focus();
    expect(mouseDown(cell(4, 1), { shiftKey: true }).defaultPrevented).toBe(true);
    await settle();
    expect(host.ranges).toEqual([]);
    expect(active()).toBe(cell(4, 1));
    mouseDown(cell(3, 0), { shiftKey: true });
    await settle();
    expect(lastRange()).toBe('1 2 | name age');
    await moveTo(middle(cell(6, 0)));
    await release();
    expect(lastRange()).toBe('2 3 4 | name age');
  });

  it('tells the app nothing when a drag gives back the range it started from', async () => {
    await setUp();
    await focusOn(3, 0);
    mouseDown(cell(4, 1), { shiftKey: true });
    await settle();
    await moveTo(middle(cell(6, 1)));
    await press({ key: 'Escape' });
    expect(marked()).toHaveLength(4);
    expect(host.ranges).toHaveLength(1);
  });

  it('renders nothing while the pointer rests', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 1)));
    const focused = vi.fn();
    const changes = new MutationObserver(focused);
    changes.observe(gridElement(), { attributes: true, subtree: true });
    const before = grid().marking.range();
    const activeBefore = grid().focus.active();
    await frames(5);
    expect(grid().marking.range()).toBe(before);
    expect(grid().focus.active()).toBe(activeBefore);
    expect(focused).not.toHaveBeenCalled();
    changes.disconnect();
    await release();
  });

  it('forgets a press when the rows change before it is a drag', async () => {
    await setUp();
    mouseDown(cell(6, 0));
    host.rows.set(people(3));
    await settle();
    await moveTo(middle(cell(2, 0)));
    expect(marked()).toEqual([]);
    await release();
    expect(host.ranges).toEqual([]);
  });

  it.each(['pointercancel', 'lostpointercapture'])('keeps the range on %s', async (type) => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(5, 0)));
    pointerOn(gridHost(), type, MOUSE);
    await settle();
    expect(lastRange()).toBe('1 2 3 | name');
    await moveTo(middle(cell(7, 0)));
    expect(marked()).toHaveLength(3);
  });
});

describe('where a drag goes (#276, D4)', () => {
  it('drags in RTL with a column pinned at the start', async () => {
    await setUp((h) => {
      h.dir.set('rtl');
      h.width.set(20);
      h.columns.set([
        { id: 'name', header: 'Name', field: 'name', width: 8, pinned: 'start' },
        { id: 'age', header: 'Age', field: 'age', width: 10 },
        { id: 'city', header: 'City', field: 'city', width: 10 },
      ]);
    });
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(4, 1)));
    expect(marked()).toEqual(['1,0', '1,1', '2,0', '2,1']);
    const box = gridHost().getBoundingClientRect();
    pointerOn(document.body, 'pointermove', {
      ...MOUSE,
      ...middle(cell(4, 1)),
      clientX: box.left - 20,
      buttons: 1,
    });
    await frames(40);
    await settle();
    await release();
    expect(lastRange()).toBe('1 2 | name age city');
  });

  it('finds columns pinned at the end of a grid wider than its columns', async () => {
    await setUp((h) => {
      h.columns.set([
        { id: 'name', header: 'Name', field: 'name', width: 20 },
        { id: 'age', header: 'Age', field: 'age', width: 6, pinned: 'end' },
        { id: 'city', header: 'City', field: 'city', width: 6, pinned: 'end' },
      ]);
    });
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(3, 2)));
    await release();
    expect(lastRange()).toBe('1 | name age city');
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(3, 1)));
    await release();
    expect(lastRange()).toBe('1 | name age');
  });

  it('keeps the focus ring clear of the line around the range', async () => {
    await setUp();
    await focusOn(3, 0);
    await shift('ArrowDown');
    expect(getComputedStyle(active(), '::after').top).toBe('2px');
    expect(getComputedStyle(cell(3, 0), '::after').top).toBe('0px');
  });

  it('scrolls at the edges, not along the first row, and marks what comes in view', async () => {
    await setUp((h) => {
      h.rows.set(people(100));
      h.height.set(15);
    });
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(2, 1)));
    expect(gridElement().scrollTop).toBe(0);
    const box = gridElement().getBoundingClientRect();
    pointerOn(document.body, 'pointermove', {
      ...MOUSE,
      clientX: box.left + 20,
      clientY: box.bottom + 50,
      buttons: 1,
    });
    await frames(30);
    await settle();
    expect(gridElement().scrollTop).toBeGreaterThan(40);
    await release();
    expect(host.ranges.at(-1)!.rows.length).toBeGreaterThan(6);
  });

  it('does not jump over hidden columns to a pinned one', async () => {
    await setUp((h) => {
      h.width.set(24);
      h.columns.set([
        { id: 'name', header: 'Name', field: 'name', width: 10 },
        { id: 'age', header: 'Age', field: 'age', width: 10 },
        { id: 'city', header: 'City', field: 'city', width: 10 },
        { id: 'id', header: 'Id', field: 'id', width: 6, pinned: 'end' },
      ]);
    });
    mouseDown(cell(3, 0));
    const pinned = middle(cell(3, 3));
    pointerOn(document.body, 'pointermove', { ...MOUSE, ...pinned, buttons: 1 });
    await frames(1);
    expect(marked()).not.toContain('1,3');
    await frames(40);
    await settle();
    await release();
    expect(lastRange()).toBe('1 | name age city id');
  });
});

describe('cells and rows (#276, D5)', () => {
  it('leaves the keys on the checkboxes to the rows', async () => {
    await setUp((h) => h.rowSelection.set('multiple'));
    await focusOn(3, 1);
    await shift('ArrowDown');
    expect(host.selected()).toEqual([1, 2]);
    expect(marked()).toEqual([]);
    await focusOn(3, 0);
    await shift('ArrowDown');
    expect(lastRange()).toBe('1 2 | name');
    await press({ key: 'a', ctrlKey: true });
    expect(host.selected()).toHaveLength(8);
  });

  it('wins over selectOnClick, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => {
      h.rowSelection.set('multiple');
      h.selectOnClick.set(true);
    });
    mouseDown(cell(3, 0));
    cell(3, 0).click();
    await settle();
    expect(host.selected()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"selectOnClick" does nothing'));
    warn.mockRestore();
  });
});
