import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridColumnGroup,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  settle,
  headers,
  headerCell,
  active,
  announcement,
  inMoveMode,
  findItem,
  item,
  press,
  pointer,
  focusHeader,
  gridElement,
  groupCell,
  fakeDelays,
  elapse,
  inResizeMode,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * Move mode in the grid, in a real browser. The key table on its own is in column-order.spec.ts.
 */

const T = WJ_GRID_EN.texts;

@Component({
  imports: [WjGrid],
  template: `
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="People"
        [style.height.rem]="27.5"
        [style.width]="'50rem'"
        [columns]="columns()"
        [columnGroups]="columnGroups()"
        [rows]="rows()"
        [rowId]="rowId"
        [reorderColumns]="true"
        [(order)]="order"
        [(visibility)]="visibility"
        [(widths)]="widths"
        (orderChange)="writes.push('order')"
        (widthsChange)="writes.push('widths')"
      />
    </div>
  `,
})
class MovingHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, resizable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ]);
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly writes: string[] = [];
}

let fixture: ComponentFixture<MovingHost>;
let host: MovingHost;
let grid: HTMLElement;

async function setUp(configure: (h: MovingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(MovingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function bodyCell(row: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`[role=gridcell][data-row="${row + 1}"]`)!;
}

/** Move column from the header menu, opened by keyboard on the header at `column`. */
async function startMove(column: number): Promise<void> {
  await focusHeader(column);
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(T.menuMove));
  await settle();
}

/** A tap on a header, a quarter of its width in from its left or right edge. */
async function tap(name: string, half: 'left' | 'right'): Promise<void> {
  const cell = headerCell(name);
  const rect = cell.getBoundingClientRect();
  const x = half === 'left' ? rect.left + rect.width / 4 : rect.right - rect.width / 4;
  pointer(cell, 'pointerdown', x, { pointerType: 'touch' });
  pointer(cell, 'pointerup', x, { pointerType: 'touch' });
  cell.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x }));
  await settle();
}

describe('WjGrid move mode: move a column with the keyboard', () => {
  it('Move column outlines the header, keeps focus on it and announces the mode', async () => {
    await setUp();
    await startMove(2);
    expect(inMoveMode()).toBe(true);
    expect(headerCell('Id').classList).toContain('moving');
    expect(active()).toBe(headerCell('Id'));
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    await expect.poll(announcement).toBe(T.moveStarted('Id', 3, 4));
  });

  it('each arrow moves one place, focus follows, Enter writes the order once', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
    expect(active()).toBe(headerCell('Id'));
    expect(inMoveMode()).toBe(true);
    await expect.poll(announcement).toBe(T.columnPosition('Id', 2, 4));
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Id', 'Name', 'Age', 'City']);
    expect(active()).toBe(headerCell('Id'));
    await expect.poll(announcement).toBe(T.columnPosition('Id', 1, 4));
    expect(host.writes).toEqual([]);

    await press('{Enter}');
    expect(inMoveMode()).toBe(false);
    expect(headerCell('Id').classList).not.toContain('moving');
    expect(host.order()).toEqual(['id', 'name', 'age', 'city']);
    expect(host.writes).toEqual(['order']);
    expect(announcement()).toBe(T.columnMoved('Id', 1, 4));
    expect(active()).toBe(headerCell('Id'));
  });

  it('ArrowRight moves towards the end; Home and End go to the first and last place', async () => {
    await setUp();
    await startMove(1);
    await press('{ArrowRight}');
    expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
    await press('{End}');
    expect(headers()).toEqual(['Name', 'Id', 'City', 'Age']);
    await expect.poll(announcement).toBe(T.columnPosition('Age', 4, 4));
    await press('{Home}');
    expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
    expect(active()).toBe(headerCell('Age'));
    await expect.poll(announcement).toBe(T.columnPosition('Age', 1, 4));
  });

  it('at the first place an arrow moves nothing and says the place again at once', async () => {
    await setUp();
    await startMove(0);
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(announcement()).toBe(T.columnPosition('Name', 1, 4));
    expect(inMoveMode()).toBe(true);
  });

  it('Escape puts the column back, says so and writes nothing', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}{ArrowLeft}');
    await press('{Escape}');
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(inMoveMode()).toBe(false);
    expect(announcement()).toBe(T.moveCancelled('Id', 3, 4));
    expect(host.writes).toEqual([]);
    expect(active()).toBe(headerCell('Id'));
  });

  it('Enter with the column back in place writes and says nothing', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}{ArrowRight}');
    fakeDelays();
    await press('{Enter}');
    expect(inMoveMode()).toBe(false);
    await elapse();
    expect(host.writes).toEqual([]);
    expect(announcement()).toBe('');
  });

  it('Tab keeps the order shown and lets focus leave', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowRight}');
    await press('{Tab}');
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'age', 'city', 'id']);
    expect(host.writes).toEqual(['order']);
    expect(active()).not.toBe(headerCell('Id'));
  });

  it('opens no menu: Alt+ArrowDown is ignored', async () => {
    await setUp();
    await startMove(1);
    await press('{Alt>}{ArrowDown}{/Alt}');
    expect(findItem(T.menuMove)).toBeUndefined();
    expect(inMoveMode()).toBe(true);
  });
});

/** Age and Id in the kept group Contact: Name, [Age, Id], City. */
function keepContact(host: MovingHost): void {
  host.columns.update((columns) =>
    columns.map((column) =>
      column.id === 'age' || column.id === 'id' ? { ...column, columnGroup: 'contact' } : column,
    ),
  );
  host.columnGroups.set([{ id: 'contact', header: 'Contact', keepTogether: true }]);
}

/** The column headers, without the group row. */
function columnHeaders(): string[] {
  return headers().filter((text) => text !== 'Contact');
}

describe('WjGrid move mode: kept groups (#447)', () => {
  it('ArrowLeft crosses a kept group in one press (CUJ 1)', async () => {
    await setUp(keepContact);
    await startMove(3);

    await press('{ArrowLeft}');

    expect(columnHeaders()).toEqual(['Name', 'City', 'Age', 'Id']);
    await expect.poll(announcement).toBe(T.columnPosition('City', 2, 4));
    await press('{Enter}');
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
  });

  it('an arrow crosses a kept group whose last column is hidden (#987)', async () => {
    await setUp((host) => {
      keepContact(host);
      host.visibility.set({ id: false, city: false });
    });
    await startMove(0);

    await press('{ArrowRight}');

    expect(columnHeaders()).toEqual(['Age', 'Name']);
    await expect.poll(announcement).toBe(T.columnPosition('Name', 2, 2));
    await press('{Enter}');
    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
  });

  it("a member stops at its group's edge and says which group (CUJ 2)", async () => {
    await setUp(keepContact);
    await startMove(2);

    await press('{ArrowRight}');

    expect(columnHeaders()).toEqual(['Name', 'Age', 'Id', 'City']);
    await expect
      .poll(announcement)
      .toBe(`${T.columnPosition('Id', 3, 4)}, ${T.keptInGroup('Contact')}`);
  });

  it("Home and End stop at the group's edges", async () => {
    await setUp(keepContact);
    await startMove(2);

    await press('{Home}');
    expect(columnHeaders()).toEqual(['Name', 'Id', 'Age', 'City']);
    await press('{Home}');
    expect(columnHeaders()).toEqual(['Name', 'Id', 'Age', 'City']);
    await expect
      .poll(announcement)
      .toBe(`${T.columnPosition('Id', 2, 4)}, ${T.keptInGroup('Contact')}`);

    await press('{End}');
    expect(columnHeaders()).toEqual(['Name', 'Age', 'Id', 'City']);
  });

  it('a tap on a kept group places the column at its nearer edge', async () => {
    await setUp(keepContact);
    await startMove(0);

    // A tap confirms the move: the right part of Age is nearer Name's own place than Id's end.
    await tap('Age', 'right');
    expect(columnHeaders()).toEqual(['Name', 'Age', 'Id', 'City']);
    await startMove(0);
    await tap('Id', 'left');
    expect(columnHeaders()).toEqual(['Age', 'Id', 'Name', 'City']);
  });

  it('does the same in RTL', async () => {
    await setUp((host) => {
      keepContact(host);
      host.dir.set('rtl');
    });
    await startMove(0);

    await press('{ArrowLeft}');
    expect(columnHeaders()).toEqual(['Age', 'Id', 'Name', 'City']);
    await press('{Escape}');
    await startMove(0);
    // In RTL the left part of Id is towards City, the group's end.
    await tap('Id', 'left');
    expect(columnHeaders()).toEqual(['Age', 'Id', 'Name', 'City']);
  });
});

/** "Move group Contact" from the header menu of the column at `column`. */
async function startGroupMove(column: number): Promise<void> {
  await focusHeader(column);
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(T.menuMoveGroup('Contact')));
  await settle();
}

describe('WjGrid move mode: group units (#447)', () => {
  it('gives a grouped column a menu for Move group, even with nothing else in it (D7)', async () => {
    await setUp((h) => {
      keepContact(h);
      h.columns.update((columns) =>
        columns.map((column) => ({
          ...column,
          sortable: false,
          resizable: false,
          hideable: false,
        })),
      );
    });

    expect(headerCell('City').getAttribute('aria-haspopup')).toBeNull();
    expect(headerCell('Age').getAttribute('aria-haspopup')).toBe('menu');
    await startGroupMove(1);
    expect(inMoveMode()).toBe(true);
  });

  it('Move group outlines the group and its columns and announces the mode', async () => {
    await setUp(keepContact);
    await startGroupMove(1);

    expect(inMoveMode()).toBe(true);
    expect(groupCell('Contact').classList).toContain('moving');
    expect(headerCell('Age').classList).toContain('moving');
    expect(headerCell('Id').classList).toContain('moving');
    expect(headerCell('City').classList).not.toContain('moving');
    expect(active()).toBe(headerCell('Age'));
    await expect.poll(announcement).toBe(T.groupMoveStarted('Contact', 2, 2, 4));
  });

  it('an arrow moves the whole group one place, Enter writes the order once', async () => {
    await setUp(keepContact);
    await startGroupMove(2);

    await press('{ArrowRight}');
    expect(columnHeaders()).toEqual(['Name', 'City', 'Age', 'Id']);
    await expect.poll(announcement).toBe(T.groupPosition('Contact', 2, 3, 4));

    await press('{Enter}');
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
    expect(host.writes).toEqual(['order']);
    await expect.poll(announcement).toBe(T.groupMoved('Contact', 2, 3, 4));
  });

  it('Home and End send the group to the ends', async () => {
    await setUp(keepContact);
    await startGroupMove(1);

    await press('{Home}');
    expect(columnHeaders()).toEqual(['Age', 'Id', 'Name', 'City']);
    await press('{End}');
    expect(columnHeaders()).toEqual(['Name', 'City', 'Age', 'Id']);
  });

  it('Escape puts the group back, says so and writes nothing', async () => {
    await setUp(keepContact);
    await startGroupMove(1);
    await press('{ArrowLeft}');

    await press('{Escape}');

    expect(columnHeaders()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
    await expect.poll(announcement).toBe(T.groupMoveCancelled('Contact', 2, 2, 4));
  });

  it('Tab keeps the order shown', async () => {
    await setUp(keepContact);
    await startGroupMove(1);
    await press('{ArrowLeft}');

    await press('{Tab}');

    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
  });

  it('a click on a group cell confirms (D10)', async () => {
    await setUp(keepContact);
    await startGroupMove(1);
    await press('{ArrowRight}');

    await userEvent.click(groupCell('Contact'));
    await settle();

    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
  });

  it('a click on a header of the group keeps the order shown, without moving', async () => {
    await setUp(keepContact);
    await startGroupMove(1);
    await press('{ArrowRight}');

    await tap('Id', 'right');

    expect(inMoveMode()).toBe(false);
    expect(columnHeaders()).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
  });

  it('a tap on another header places the group at its nearer edge', async () => {
    await setUp(keepContact);
    await startGroupMove(1);

    await tap('Name', 'left');

    expect(columnHeaders()).toEqual(['Age', 'Id', 'Name', 'City']);
  });

  it('mirrors the arrows in RTL', async () => {
    await setUp((h) => {
      keepContact(h);
      h.dir.set('rtl');
    });
    await startGroupMove(1);

    await press('{ArrowLeft}');

    expect(columnHeaders()).toEqual(['Name', 'City', 'Age', 'Id']);
  });

  it('ends without a word when its origin column is hidden, not when another member is', async () => {
    await setUp((h) => {
      keepContact(h);
      h.columns.update((columns) => columns.map((column) => ({ ...column, hideable: true })));
    });
    await startGroupMove(1);
    await press('{ArrowRight}');

    host.visibility.set({ id: false });
    await settle();
    expect(inMoveMode()).toBe(true);
    expect(headerCell('Age').classList).toContain('moving');

    host.visibility.set({ id: false, age: false });
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(host.writes).toEqual([]);
    expect(announcement()).not.toContain('cancelled');
  });
});

describe('WjGrid move mode: tap to place', () => {
  it('a tap on the right half of another header places the column after it, without sorting', async () => {
    await setUp();
    await startMove(3);
    await tap('Name', 'right');
    expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
    expect(host.writes).toEqual(['order']);
    expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
    expect(announcement()).toBe(T.columnMoved('City', 2, 4));
  });

  it('a tap on the left half places the column before it', async () => {
    await setUp();
    await startMove(0);
    await tap('City', 'left');
    expect(headers()).toEqual(['Age', 'Id', 'Name', 'City']);
    expect(host.writes).toEqual(['order']);
  });

  it('a pan moves nothing and keeps the mode', async () => {
    await setUp();
    await startMove(3);
    const name = headerCell('Name');
    const x = name.getBoundingClientRect().left + 8;
    pointer(name, 'pointerdown', x, { pointerType: 'touch' });
    pointer(name, 'pointermove', x - 40, { pointerType: 'touch' });
    pointer(name, 'pointercancel', x - 40, { pointerType: 'touch' });
    await settle();
    expect(inMoveMode()).toBe(true);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
  });

  it('a click on the moving header keeps the order shown, without sorting', async () => {
    await setUp();
    await startMove(1);
    await press('{ArrowRight}');
    await userEvent.click(headerCell('Age'));
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
    expect(headerCell('Age').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('a click on a data cell keeps the order shown', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');
    await userEvent.click(bodyCell(3));
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
    expect(host.writes).toEqual(['order']);
  });

  it('a press on a resize handle keeps the order shown and starts no resize', async () => {
    await setUp();
    await startMove(0);
    await press('{ArrowRight}');
    const handle = headerCell('Age').querySelector<HTMLElement>('.resize-handle')!;
    const x = handle.getBoundingClientRect().left + 2;
    pointer(handle, 'pointerdown', x);
    pointer(handle, 'pointermove', x + 60);
    pointer(handle, 'pointerup', x + 60);
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['age', 'name', 'id', 'city']);
    expect(inResizeMode()).toBe(false);
    expect(host.writes).toEqual(['order']);
  });
});

describe('WjGrid move mode: the order around the mode', () => {
  it('moves across a hidden column', async () => {
    await setUp((host) => host.visibility.set({ id: false }));
    await startMove(2);
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'City', 'Age']);
    await expect.poll(announcement).toBe(T.columnPosition('City', 2, 3));
    await press('{Enter}');
    expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
  });

  it('ends without a word when the app removes the column', async () => {
    await setUp();
    await startMove(3);
    fakeDelays();
    host.columns.update((columns) => columns.filter((column) => column.id !== 'city'));
    await settle();
    expect(inMoveMode()).toBe(false);
    await elapse();
    expect(announcement()).toBe('');
    expect(host.writes).toEqual([]);
  });

  it('keeps the pending move when the app writes order', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');
    host.order.set(['city', 'name', 'age', 'id']);
    await settle();
    expect(inMoveMode()).toBe(true);
    expect(headers()).toEqual(['City', 'Name', 'Id', 'Age']);
    await press('{Enter}');
    expect(host.order()).toEqual(['city', 'name', 'id', 'age']);
  });

  it('mirrors the arrows and the halves in RTL', async () => {
    await setUp((host) => host.dir.set('rtl'));
    await startMove(2);
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'Age', 'City', 'Id']);
    await press('{Escape}');
    await startMove(3);
    // In RTL the left half of a header is its end: City goes after Name.
    await tap('Name', 'left');
    expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
  });
});

/*
 * Characterization of the move mode: what the code does today, each `preventDefault()`
 * included, so a change to the classes behind the grid cannot change it unnoticed.
 */
describe('WjGrid move mode, characterization', () => {
  function keydown(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    active().dispatchEvent(event);
    return event;
  }

  it('commits the order shown when focus leaves by script', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);

    active().blur();
    await settle();

    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
    expect(host.writes).toEqual(['order']);
  });

  it('stays in move mode when the header that lost focus is no longer in the page', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');

    headerCell('Id').remove();
    await settle();

    expect(inMoveMode()).toBe(true);
    expect(host.writes).toEqual([]);
  });

  it('keeps the mode on a click whose press started on another header', async () => {
    await setUp();
    await startMove(3);
    const name = headerCell('Name');
    const age = headerCell('Age');
    const x = name.getBoundingClientRect().left + 8;
    pointer(name, 'pointerdown', x, { pointerType: 'touch' });
    pointer(name, 'pointerup', x, { pointerType: 'touch' });
    age.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x }));
    await settle();

    expect(inMoveMode()).toBe(true);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
  });

  it('commits the order shown on a click on a data cell that leaves focus on the header', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');

    bodyCell(3).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();

    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
  });

  it('sends the column to the near edge of its own group on a tap in another pin side', async () => {
    await setUp((host) =>
      host.columns.update((cs) =>
        cs.map((column) =>
          column.id === 'name'
            ? { ...column, pinned: 'start' as const }
            : column.id === 'city'
              ? { ...column, pinned: 'end' as const }
              : column,
        ),
      ),
    );
    await startMove(2);
    expect(active()).toBe(headerCell('Id'));

    await tap('Name', 'right');
    expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);

    await startMove(1);
    expect(active()).toBe(headerCell('Id'));
    await tap('City', 'left');
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.order()).toEqual(['name', 'age', 'id', 'city']);
  });

  it('ends move mode without a write when the column is removed', async () => {
    await setUp();
    await startMove(2);
    await press('{ArrowLeft}');

    host.columns.update((cs) => cs.filter((column) => column.id !== 'id'));
    await settle();

    expect(inMoveMode()).toBe(false);
    expect(host.writes).toEqual([]);
    expect(headers()).toEqual(['Name', 'Age', 'City']);
  });

  it('prevents the default of every move-mode key except Tab, Alt+Enter and keys it passes on', async () => {
    await setUp();
    await startMove(1);

    expect(keydown('ArrowRight').defaultPrevented).toBe(true);
    await settle();
    expect(keydown('ArrowLeft', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(keydown('ArrowUp').defaultPrevented).toBe(true);
    expect(keydown(' ').defaultPrevented).toBe(true);
    expect(keydown('Home', { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(keydown('F10', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(keydown('a').defaultPrevented).toBe(false);
    expect(keydown('Enter', { altKey: true }).defaultPrevented).toBe(false);
    expect(inMoveMode()).toBe(true);

    expect(keydown('Escape').defaultPrevented).toBe(true);
    await settle();
    expect(inMoveMode()).toBe(false);

    await startMove(1);
    expect(keydown('Enter').defaultPrevented).toBe(true);
    await settle();
    expect(inMoveMode()).toBe(false);

    await startMove(1);
    expect(keydown('Tab').defaultPrevented).toBe(false);
  });
});
