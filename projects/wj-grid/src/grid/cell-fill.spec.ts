import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellRange,
  type WjGridCellsChange,
  type WjGridColumn,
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
import { MOUSE, middle, mouseDown, moveTo, release } from './testing/mouse';
import { type Person, people } from './testing/people';

/* Repeating values with the handle and Ctrl+D (#276, D8 to D10). P0 is row 2; ages are 0, 1, 2… */

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', width: 10 },
  { id: 'age', header: 'Age', field: 'age', width: 10, editable: true },
  { id: 'city', header: 'City', field: 'city', width: 10, editable: (row) => row.id !== 3 },
];

@Component({
  imports: [WjGrid],
  template: `
    <button type="button" id="outside">Outside</button>
    <wj-grid
      ariaLabel="People"
      [cellSelection]="on()"
      [rowSelection]="selection()"
      [dir]="dir()"
      [style.height.rem]="30"
      [style.width.rem]="width()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId()"
      (cellRangeChange)="ranges.push($event)"
      (cellsChange)="apply($event)"
    />
  `,
})
class FillHost {
  readonly on = signal(true);
  readonly columns = signal(COLUMNS);
  readonly rows = signal<readonly Person[]>(people(8));
  readonly rowId = signal<((row: Person) => number) | undefined>((row) => row.id);
  readonly width = signal(50);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly selection = signal<'multiple' | undefined>(undefined);
  readonly ranges: (WjGridCellRange<Person> | null)[] = [];
  readonly events: WjGridCellsChange<Person>[] = [];

  /** As an app does: new row objects with the new values. */
  apply(event: WjGridCellsChange<Person>): void {
    this.events.push(event);
    this.rows.update((rows) =>
      rows.map((row) =>
        event.changes
          .filter((change) => change.row === row)
          .reduce((next, change) => ({ ...next, [change.columnId]: change.value }), row),
      ),
    );
  }
}

let fixture: ComponentFixture<FillHost>;
let host: FillHost;

async function setUp(configure: (h: FillHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(FillHost);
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

const FILL = { key: 'd', ctrlKey: true };

/** Marks the cells between two corners, by their places in the DOM. */
async function mark(from: [number, number], to: [number, number]): Promise<void> {
  mouseDown(cell(...from));
  await settle();
  mouseDown(cell(...to), { shiftKey: true });
  await release();
}

function handle(): HTMLElement | null {
  const found = gridElement().querySelector<HTMLElement>('[data-wj-grid-fill]');
  return found && getComputedStyle(found).display !== 'none' ? found : null;
}

function ages(): number[] {
  return host.rows().map((row) => row.age);
}

function toFill(): number {
  return gridElement().querySelectorAll('[data-wj-grid-fill-target]').length;
}

describe('Ctrl+D (#276, D10)', () => {
  it('repeats the first row of the range, in one event, and keeps the range', async () => {
    await setUp();
    await mark([3, 0], [6, 2]);
    expect((await press(FILL)).defaultPrevented).toBe(true);
    expect(host.events).toHaveLength(1);
    expect(host.events[0].source).toBe('fill');
    expect(ages()).toEqual([0, 1, 1, 1, 1, 5, 6, 7]);
    // Name is not editable, nor is the city of P3.
    expect(host.rows().map((row) => row.name)).toEqual(people(8).map((row) => row.name));
    expect(host.rows().map((row) => row.city)).toEqual('C0 C1 C1 C3 C1 C5 C6 C7'.split(' '));
    expect(announcement()).toBe('5 cells filled');
    expect(host.ranges.at(-1)!.rows).toHaveLength(4);
  });

  it('says so when there is nothing to change, without an event', async () => {
    await setUp((h) => h.rows.update((rows) => rows.map((row) => ({ ...row, age: 7 }))));
    await mark([3, 1], [5, 1]);
    await press(FILL);
    expect(host.events).toEqual([]);
    expect(announcement()).toBe('Nothing to fill');
  });

  it('fills once while the key is held', async () => {
    await setUp();
    await mark([3, 1], [5, 1]);
    await press(FILL);
    expect((await press({ ...FILL, repeat: true })).defaultPrevented).toBe(true);
    expect(announcement()).toBe('2 cells filled');
  });

  it('keeps a held key when the answer of the app ends the range', async () => {
    await setUp((h) => h.rowId.set(undefined));
    await mark([3, 1], [5, 1]);
    await press({ key: 'd', metaKey: true });
    expect(host.events).toHaveLength(1);
    expect(host.ranges.at(-1)).toBeNull();
    expect((await press({ ...FILL, repeat: true })).defaultPrevented).toBe(true);
    expect((await press(FILL)).defaultPrevented).toBe(false);
  });

  it('says so when the app’s function allows no cell', async () => {
    await setUp((h) => h.columns.set([{ ...COLUMNS[1], editable: () => false }]));
    await mark([3, 0], [5, 0]);
    await press(FILL);
    expect(host.events).toEqual([]);
    expect(announcement()).toBe('Nothing to fill');
  });

  it('is the browser’s without a range of rows, or an editable column in it', async () => {
    await setUp();
    cell(3, 1).focus();
    await settle();
    expect((await press(FILL)).defaultPrevented).toBe(false);
    await mark([3, 1], [3, 2]);
    expect((await press(FILL)).defaultPrevented).toBe(false);
    await mark([3, 0], [5, 0]);
    expect((await press(FILL)).defaultPrevented).toBe(false);
    expect(host.events).toEqual([]);
  });
});

describe('the handle (#276, D10)', () => {
  it('is at the bottom end corner, whichever way the range was marked', async () => {
    await setUp();
    expect(handle()).toBeNull();
    await mark([5, 2], [3, 1]);
    expect(cell(5, 2).contains(handle())).toBe(true);
    expect(handle()!.getAttribute('aria-hidden')).toBe('true');
    await press({ key: 'ArrowLeft' });
    expect(handle()).toBeNull();
  });

  it('is not there without an editable column, a row below, or after a touch', async () => {
    await setUp();
    await mark([3, 0], [5, 0]);
    expect(handle()).toBeNull();
    await mark([7, 1], [9, 1]);
    expect(handle()).toBeNull();
    await mark([3, 1], [4, 1]);
    expect(handle()).not.toBeNull();
    pointerOn(cell(4, 1), 'pointerdown', { ...MOUSE, pointerType: 'touch' });
    await settle();
    expect(handle()).toBeNull();
  });

  it('repeats the source rows over those it is dragged to, and marks them all', async () => {
    await setUp();
    await mark([3, 1], [4, 1]);
    expect(mouseDown(handle()!).defaultPrevented).toBe(true);
    await moveTo(middle(cell(7, 0)));
    expect(toFill()).toBe(3);
    expect(host.events).toEqual([]);
    await release();
    expect(toFill()).toBe(0);
    expect(ages()).toEqual([0, 1, 2, 1, 2, 1, 6, 7]);
    expect(host.ranges.at(-1)!.rows.map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
    expect(active()).toBe(cell(7, 1));
    expect(announcement()).toBe('3 cells filled');
  });

  it('fills from the active cell alone', async () => {
    await setUp();
    cell(3, 1).focus();
    await settle();
    mouseDown(handle()!);
    await moveTo(middle(cell(5, 1)));
    await release();
    expect(ages().slice(0, 5)).toEqual([0, 1, 1, 1, 4]);
  });

  it('gives up on Escape, also when focus was outside the grid', async () => {
    await setUp();
    await mark([3, 1], [4, 1]);
    document.getElementById('outside')!.focus();
    await settle();
    mouseDown(handle()!);
    await moveTo(middle(cell(7, 1)));
    await press({ key: 'Escape' });
    await release();
    expect(host.events).toEqual([]);
    expect(toFill()).toBe(0);
    expect(host.ranges.at(-1)!.rows).toHaveLength(2);
  });

  it.each([
    ['released on the source', async () => moveTo(middle(cell(3, 1)))],
    ['the pointer lost', async () => pointerOn(gridElement(), 'lostpointercapture', MOUSE)],
    ['other rows', async () => host.rows.set(people(7))],
  ])('fills nothing with %s', async (_name, interrupt) => {
    await setUp();
    await mark([3, 1], [4, 1]);
    mouseDown(handle()!);
    await moveTo(middle(cell(7, 1)));
    await interrupt();
    await settle();
    await release();
    expect(host.events).toEqual([]);
    expect(toFill()).toBe(0);
  });
});

describe('the handle beside other things (#276, D10)', () => {
  it('goes under a column pinned at the start, in RTL too', async () => {
    await setUp((h) => {
      h.dir.set('rtl');
      h.width.set(16);
      h.columns.set([
        { ...COLUMNS[0], width: 6, pinned: 'start' },
        { ...COLUMNS[1], width: 6 },
        { ...COLUMNS[2], width: 20 },
      ]);
    });
    await mark([3, 1], [4, 1]);
    gridElement().scrollLeft = -110;
    await settle();
    const box = handle()!.getBoundingClientRect();
    const pinned = cell(4, 0).getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(pinned.left);
    const top = document.elementFromPoint(box.left + 4, box.top + box.height / 2);
    expect(top!.closest('[data-wj-grid-fill]')).toBeNull();
  });

  it('is not there for a pen', async () => {
    await setUp();
    await mark([3, 1], [4, 1]);
    pointerOn(cell(4, 1), 'pointerdown', { ...MOUSE, pointerType: 'pen' });
    await settle();
    expect(handle()).toBeNull();
  });

  it('fills nothing on a click, and the next click counts', async () => {
    await setUp();
    await mark([3, 1], [4, 1]);
    mouseDown(handle()!);
    await release();
    expect(host.events).toEqual([]);
    mouseDown(cell(6, 1));
    await release();
    expect(active()).toBe(cell(6, 1));
  });

  it('skips a column of checkboxes in the range', async () => {
    await setUp((h) => {
      const selector = { id: 'pick', header: 'Pick', rowSelector: true };
      h.columns.set([COLUMNS[1], selector, COLUMNS[2]]);
      h.selection.set('multiple');
    });
    await mark([3, 0], [5, 2]);
    await press(FILL);
    expect(host.events[0].changes.map((change) => change.columnId)).toEqual(['age', 'city', 'age']);
  });

  it.each([
    ['other columns', () => host.columns.set(COLUMNS.slice(1))],
    ['cellSelection turned off', () => host.on.set(false)],
  ])('ends a drag at %s', async (_name, interrupt) => {
    await setUp();
    await mark([3, 1], [4, 1]);
    mouseDown(handle()!);
    await moveTo(middle(cell(7, 1)));
    interrupt();
    await settle();
    await release();
    expect(host.events).toEqual([]);
    expect(toFill()).toBe(0);
  });
});

describe('editable cells (#276, D8)', () => {
  it('say they are not read-only, in a grid that can change them', async () => {
    await setUp();
    expect(cell(3, 1).getAttribute('aria-readonly')).toBe('false');
    expect(cell(5, 2).hasAttribute('aria-readonly')).toBe(false);
    expect(cell(3, 0).hasAttribute('aria-readonly')).toBe(false);
    host.on.set(false);
    await settle();
    expect(cell(3, 1).hasAttribute('aria-readonly')).toBe(false);
  });
});
