import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  WjGridFullWidthRow,
  WjGridPaginator,
  WjGridRowDetail,
  type WjGridRowSelection,
  type WjGridRowsMove,
  type WjGridSortKey,
  wjGridMoveRows,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  cell,
  elapse,
  fakeDelays,
  findCell,
  findItem,
  gridElement,
  item,
  liveRegionText,
  press,
  settle,
  useGrid,
  SPEC_POINTER_ID,
} from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* Rows the user moves with keys, or by two taps (#289, D1 to D7), on a real grid. */

interface Task {
  readonly id: string;
  readonly title: string;
  readonly team: string;
}

const task = (id: string): Task => ({ id, title: `Task ${id}`, team: 'T' });
const [HANDLE, TITLE] = [0, 1];

@Component({
  imports: [WjGrid, WjGridFullWidthRow, WjGridPaginator, WjGridRowDetail],
  template: `
    <input id="outside" />
    <wj-grid
      #grid
      ariaLabel="Tasks"
      [cardBelow]="cards() ? 100 : undefined"
      [cellMenu]="hasMenu()"
      [columns]="columns()"
      [isFullWidthRow]="isNotice()"
      [groupBy]="groupBy()"
      [moveRows]="moveRows()"
      [rowFilter]="filter()"
      [rowId]="hasRowId() ? rowId : undefined"
      [rowSelection]="selection()"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="20"
      [style.width.rem]="40"
      [(selectedKeys)]="selected"
      (rowsMove)="onMove($event)"
    >
      <ng-template let-row [wjGridFullWidthRow]="rows()">Notice {{ row.id }}</ng-template>
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()">Detail</ng-template>
      }
    </wj-grid>
    @if (pageSize(); as size) {
      <wj-grid-paginator [for]="grid" [pageSize]="size" [(pageIndex)]="page" />
    }
  `,
})
class TasksHost {
  readonly rows = signal<readonly Task[]>(Array.from('abcde', task));
  readonly moveRows = signal<boolean | ((row: Task) => boolean)>(true);
  readonly hasMenu = signal(false);
  readonly hasRowId = signal(true);
  readonly pageSize = signal<number | undefined>(undefined);
  readonly page = signal(0);
  readonly hasDetails = signal(false);
  readonly cards = signal(false);
  readonly isNotice = signal<((row: Task) => boolean) | undefined>(undefined);
  readonly filter = signal<((row: Task) => boolean) | undefined>(undefined);
  readonly groupBy = signal<readonly string[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly rowId = (row: Task): string => row.id;
  readonly columns = signal<readonly WjGridColumn<Task>[]>([
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'title', header: 'Title', field: 'title', sortable: true, rowHeader: true },
    { id: 'team', header: 'Team', field: 'team', groupable: true },
  ]);
  /** What the app does with a move. */
  answer: (move: WjGridRowsMove<Task>) => void = (move) =>
    this.rows.update((rows) => wjGridMoveRows(rows, move));
  readonly moves: string[] = [];

  onMove(move: WjGridRowsMove<Task>): void {
    const moved = move.rows.map(({ id }) => id).join('');
    this.moves.push(`${moved} ${move.side} ${move.anchor?.id}`);
    this.answer(move);
  }
}

let host: TasksHost;

async function setUp(configure: (h: TasksHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(TasksHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const order = (): string =>
  host
    .rows()
    .map(({ id }) => id)
    .join('');
const line = (): HTMLElement | null => gridElement().querySelector('.row-line');
const handleOf = (at: HTMLElement): HTMLElement | null =>
  at.querySelector('[data-wj-grid-row-handle]');
/** The rows count from 1 for the header, as `cell` does: row a is 2. */
const rowNumber = (id: string): number => host.rows().findIndex((row) => row.id === id) + 2;

/** Focuses the handle's cell of a row, and starts the mode. */
async function hold(id: string): Promise<void> {
  cell(rowNumber(id), HANDLE).focus();
  await settle();
  await press('{Enter}');
}

async function tap(target: HTMLElement, half: 'upper' | 'lower' = 'upper'): Promise<void> {
  const box = target.getBoundingClientRect();
  const clientY = box.top + box.height * (half === 'upper' ? 0.25 : 0.75);
  mouseDown(target);
  release();
  target.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, clientX: box.left + 5, clientY }),
  );
  await settle();
}

describe('moveRows: the handles (#289, D2, D4)', () => {
  it('has a named handle in each row that may move, and none in its header', async () => {
    await setUp((h) => h.moveRows.set((row) => row.id !== 'b'));
    expect(handleOf(cell(2, HANDLE))?.getAttribute('aria-label')).toBe('Move Task a');
    expect(handleOf(cell(3, HANDLE))).toBeNull();
    expect(cell(1, HANDLE).textContent!.trim()).toBe('');
    expect(cell(1, HANDLE).getAttribute('aria-label')).toBe('Move');
  });

  it('has no column of handles without moveRows', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.moveRows.set(false));
    expect(cell(1, 0).textContent).toContain('Title');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('has no "moveRows"'));
    warn.mockRestore();
  });

  it.each<[string, (h: TasksHost) => void]>([
    ['needs "rowId"', (h) => h.hasRowId.set(false)],
    ['needs a column with "rowHandle"', (h) => h.columns.update((columns) => columns.slice(1))],
  ])('warns that it %s', async (text, configure) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp(configure);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"moveRows" ${text}`));
    expect(gridElement().querySelector('[data-wj-grid-row-handle]')).toBeNull();
    warn.mockRestore();
  });

  it('is off while a sort or groups say where rows are, and says why', async () => {
    fakeDelays();
    await setUp((h) => h.sort.set([{ columnId: 'title', direction: 'asc' }]));
    expect(handleOf(cell(2, HANDLE))?.getAttribute('aria-disabled')).toBe('true');
    await hold('a');
    expect(line()).toBeNull();
    await elapse();
    expect(liveRegionText()).toContain('Remove the sort');
    host.sort.set([]);
    await settle();
    expect(handleOf(cell(2, HANDLE))?.hasAttribute('aria-disabled')).toBe(false);
  });

  it('names the handle after the first value when no column names the row', async () => {
    await setUp((h) =>
      h.columns.update(([handle, ...others]) => [
        handle,
        ...others.map((column) => ({ ...column, rowHeader: false })),
      ]),
    );
    expect(handleOf(cell(2, HANDLE))?.getAttribute('aria-label')).toBe('Move Task a');
  });

  it('leaves the labels of groups in the first column with data', async () => {
    await setUp((h) => h.groupBy.set(['team']));
    const group = gridElement().querySelector<HTMLElement>('[role=row][aria-level="1"]')!;
    expect(group.querySelector('[data-col="0"]')!.textContent!.trim()).toBe('');
    expect(group.querySelector('[data-col="1"]')!.textContent).toContain('T');
  });

  it('leaves the button of a detail in the first column with data', async () => {
    await setUp((h) => h.hasDetails.set(true));
    expect(cell(2, TITLE).querySelector('[data-wj-grid-detail-toggle]')).not.toBeNull();
    await hold('a');
    expect(line()).not.toBeNull();
    expect(gridElement().querySelector('[data-wj-grid-detail]')).toBeNull();
  });
});

describe('moveRows: move mode (#289, D5, D6)', () => {
  it('moves a row down and up, with the focus on it', async () => {
    await setUp();
    await hold('b');
    await press('{ArrowDown}{ArrowDown}');
    expect(order()).toBe('abcde');
    await press('{Enter}');
    expect(host.moves).toEqual(['b after d']);
    expect(order()).toBe('acdbe');
    expect(active()).toBe(cell(5, HANDLE));
    await press('{Enter}{ArrowUp}{Enter}');
    expect(order()).toBe('acbde');
    expect(line()).toBeNull();
  });

  it('goes to the first and the last place, and no further', async () => {
    await setUp();
    await hold('c');
    await press('{End}{ArrowDown}{Enter}');
    expect(order()).toBe('abdec');
    await press('{Enter}{Home}{ArrowUp}{Enter}');
    expect(order()).toBe('cabde');
  });

  it('draws the line at the place, and dims what moves', async () => {
    await setUp();
    await hold('b');
    const row = (n: number): HTMLElement => cell(n, HANDLE).closest<HTMLElement>('[role=row]')!;
    expect(row(3).classList).toContain('moving');
    await press('{ArrowDown}');
    const bottom = row(4).getBoundingClientRect().bottom;
    expect(Math.abs(line()!.getBoundingClientRect().top - bottom)).toBeLessThan(3);
  });

  it.each(['{Escape}', '{Enter}'])('tells the app nothing by %s where it started', async (key) => {
    await setUp();
    await hold('b');
    if (key === '{Escape}') {
      await press('{ArrowDown}');
    }
    await press(key);
    expect(host.moves).toEqual([]);
    expect(line()).toBeNull();
    expect(active()).toBe(cell(3, HANDLE));
  });

  it('gives up when the focus leaves the grid', async () => {
    await setUp();
    await hold('b');
    await press('{ArrowDown}');
    document.querySelector<HTMLElement>('#outside')!.focus();
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('scrolls to the place in a long list, and shows the row there', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 300 }, (_, index) => task(`n${index}`))));
    await hold('n1');
    await press('{PageDown}');
    const { top, bottom } = line()!.getBoundingClientRect();
    const box = gridElement().getBoundingClientRect();
    expect(gridElement().scrollTop).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(box.top);
    expect(bottom).toBeLessThan(box.bottom);
    await press('{End}{Enter}');
    expect(host.moves).toEqual(['n1 after n299']);
    expect(active()).toBe(cell(301, HANDLE));
    expect(active().getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom);
  });

  it('does not confirm by the Enter that is still held', async () => {
    await setUp();
    await hold('b');
    active().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }),
    );
    await settle();
    expect(line()).not.toBeNull();
  });

  it('draws the last place under the open detail of the last row', async () => {
    await setUp((h) => h.hasDetails.set(true));
    cell(6, TITLE).querySelector<HTMLElement>('[data-wj-grid-detail-toggle]')!.click();
    await settle();
    await hold('b');
    await press('{End}');
    const { bottom } = gridElement().querySelector('.row-detail')!.getBoundingClientRect();
    expect(Math.abs(line()!.getBoundingClientRect().top - bottom)).toBeLessThan(3);
  });

  it('starts no range and selects no row by the click that places', async () => {
    await setUp((h) => h.selection.set('multiple'));
    await tap(handleOf(cell(2, HANDLE))!);
    await tap(cell(4, TITLE), 'lower');
    expect(order()).toBe('bcade');
    expect(host.selected()).toEqual([]);
  });

  it('says the position, then that the rows moved', async () => {
    fakeDelays();
    await setUp();
    await hold('b');
    await elapse();
    expect(liveRegionText()).toContain('Moving Task b, position 2 of 5');
    await press('{ArrowDown}');
    await elapse();
    expect(liveRegionText()).toContain('position 3 of 5');
    await press('{Enter}');
    await elapse();
    expect(liveRegionText()).toContain('Task b moved');
  });

  it('follows the row when the app answers late', async () => {
    fakeDelays();
    await setUp((h) => (h.answer = () => undefined));
    await hold('b');
    await press('{End}{Enter}');
    expect(active()).toBe(cell(3, HANDLE));
    host.rows.set(Array.from('acdeb', task));
    await elapse();
    expect(active()).toBe(cell(6, HANDLE));
    expect(liveRegionText()).toContain('Task b moved');
  });

  it('says and shows nothing when the app answers after the user went on', async () => {
    fakeDelays();
    await setUp((h) => (h.answer = () => undefined));
    await hold('b');
    await press('{End}{Enter}');
    expect(host.moves).toEqual(['b after e']);
    await press('{ArrowRight}');
    host.rows.set(Array.from('acdeb', task));
    await elapse();
    expect(liveRegionText()).not.toContain('moved');
  });

  it('ends when what moves is gone, or a sort comes', async () => {
    await setUp();
    await hold('b');
    host.rows.set(Array.from('acde', task));
    await settle();
    expect(line()).toBeNull();
    await hold('c');
    host.sort.set([{ columnId: 'title', direction: 'desc' }]);
    await settle();
    expect(line()).toBeNull();
  });

  it('starts again from its row when the place is gone', async () => {
    await setUp();
    await hold('b');
    await press('{End}');
    host.rows.set(Array.from('abcd', task));
    await settle();
    await press('{Enter}');
    expect(host.moves).toEqual([]);
  });

  it('lands next to the row it reached, past those a filter hides', async () => {
    await setUp((h) => h.filter.set((row) => row.id !== 'c'));
    cell(3, HANDLE).focus();
    await press('{Enter}{ArrowUp}{Enter}');
    expect(order()).toBe('bacde');
    cell(2, HANDLE).focus();
    await press('{Enter}{End}{ArrowUp}{Enter}');
    expect(host.moves.at(-1)).toBe('b after d');
  });

  it('moves past a row that is one cell, which has no handle', async () => {
    await setUp((h) => h.isNotice.set((row) => row.id === 'c'));
    await hold('b');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toEqual(['b after c']);
    expect(order()).toBe('acbde');
  });
});

describe('moveRows: what happens during a move (#289, D6)', () => {
  it('gives up by a press on the handle that resizes a column', async () => {
    await setUp((h) =>
      h.columns.update((columns) => columns.map((column) => ({ ...column, resizable: true }))),
    );
    await hold('b');
    await press('{ArrowDown}');
    const edge = gridElement().querySelector<HTMLElement>('.resize-handle')!;
    edge.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 1,
        isPrimary: true,
        pointerId: SPEC_POINTER_ID,
        pointerType: 'mouse',
      }),
    );
    await settle();
    expect(host.moves).toEqual([]);
    expect(line()).toBeNull();
  });

  it('leaves the view where the user scrolled it, when rows change', async () => {
    const many = Array.from({ length: 300 }, (_, index) => task(`n${index}`));
    await setUp((h) => h.rows.set(many));
    await hold('n1');
    gridElement().scrollTop = 3000;
    await settle();
    host.rows.set([task('new'), ...many]);
    await settle();
    expect(gridElement().scrollTop).toBeGreaterThan(2900);
    expect(line()).not.toBeNull();
  });

  it('ends when a row that moves may not any more', async () => {
    await setUp();
    await hold('b');
    await press('{ArrowDown}');
    host.moveRows.set((row) => row.id !== 'b');
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('counts over all pages, and keeps to the one shown', async () => {
    fakeDelays();
    await setUp((h) => {
      h.pageSize.set(2);
      h.page.set(1);
    });
    cell(2, HANDLE).focus();
    await press('{Enter}');
    await elapse();
    expect(liveRegionText()).toContain('Moving Task c, position 3 of 5');
    await press('{End}{Enter}');
    expect(host.moves).toEqual(['c after d']);
    expect(order()).toBe('abdce');
  });

  it('ends when the page changes', async () => {
    await setUp((h) => h.pageSize.set(2));
    await hold('b');
    host.page.set(1);
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('ends when cards come', async () => {
    await setUp();
    await hold('b');
    host.cards.set(true);
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('gives up by a click on a widget, which does what it does', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.hasDetails.set(true);
      h.columns.update((columns) => [
        ...columns,
        { id: 'select', header: 'Select', rowSelector: true },
      ]);
    });
    await hold('b');
    await tap(cell(4, 3).querySelector('input')!);
    expect(line()).toBeNull();
    expect(host.selected()).toEqual(['c']);
    await hold('b');
    await tap(cell(4, TITLE).querySelector('[data-wj-grid-detail-toggle]')!);
    expect(gridElement().querySelector('.row-detail')).not.toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('opens no editor by a double tap on the place', async () => {
    await setUp((h) =>
      h.columns.update((columns) => columns.map((column) => ({ ...column, editable: true }))),
    );
    await tap(handleOf(cell(2, HANDLE))!);
    const target = cell(4, TITLE);
    await tap(target, 'lower');
    target.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }),
    );
    await settle();
    expect(order()).toBe('bcade');
    expect(gridElement().querySelector('wj-grid-cell-editor')).toBeNull();
  });

  it('leaves the shortcuts of the browser alone', async () => {
    await setUp();
    await hold('b');
    const event = new KeyboardEvent('keydown', {
      key: 'f',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    active().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(line()).not.toBeNull();
  });

  it('goes back up by a page', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 300 }, (_, index) => task(`n${index}`))));
    await hold('n1');
    await press('{End}{PageUp}{Enter}');
    const at = host.rows().findIndex(({ id }) => id === 'n1');
    expect(at).toBeLessThan(298);
    expect(at).toBeGreaterThan(280);
  });
});

describe('moveRows: several rows (#289, D3)', () => {
  const several = (h: TasksHost): void => {
    h.selection.set('multiple');
    h.selected.set(['a', 'd']);
  };

  it('takes the selected rows along, together', async () => {
    await setUp(several);
    await hold('d');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toEqual(['ad after e']);
    expect(order()).toBe('bcead');
  });

  it('brings them together at the row it started from', async () => {
    await setUp(several);
    await hold('d');
    await press('{Enter}');
    expect(order()).toBe('bcade');
  });

  it('moves a row alone that is not selected, and leaves those that may not', async () => {
    await setUp((h) => {
      several(h);
      h.moveRows.set((row) => row.id !== 'a');
    });
    await hold('b');
    await press('{ArrowDown}{Enter}');
    await hold('d');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toEqual(['b after c', 'd after e']);
  });

  it('does not start when every row would move', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['a', 'b', 'c', 'd', 'e']);
    });
    await hold('b');
    expect(line()).toBeNull();
  });
});

describe('moveRows: two taps and the menu (#289, D6, D7)', () => {
  it('moves by a click on the handle and one on a row, by its half', async () => {
    await setUp();
    await tap(handleOf(cell(2, HANDLE))!);
    expect(line()).not.toBeNull();
    expect(active()).toBe(cell(2, HANDLE));
    await tap(cell(5, TITLE), 'lower');
    expect(order()).toBe('bcdae');
    expect(active()).toBe(cell(5, HANDLE));
    await tap(handleOf(cell(5, HANDLE))!);
    await tap(cell(2, TITLE), 'upper');
    expect(order()).toBe('abcde');
  });

  it('gives up by a click on the header', async () => {
    await setUp();
    await tap(handleOf(cell(2, HANDLE))!);
    await tap(cell(1, TITLE));
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
    expect(gridElement().querySelector('[aria-sort=ascending]')).toBeNull();
  });

  it('has a menu on the handle alone without cellMenu', async () => {
    await setUp();
    cell(3, TITLE).focus();
    await press('{Shift>}{F10}{/Shift}');
    expect(findItem('Move row')).toBeUndefined();
    cell(3, HANDLE).focus();
    await press('{Shift>}{F10}{/Shift}');
    item('Move row').click();
    await settle();
    expect(line()).not.toBeNull();
    expect(active()).toBe(cell(3, HANDLE));
    await press('{ArrowUp}{Enter}');
    expect(order()).toBe('bacde');
  });

  it('is in the menu of a cell, disabled under a sort', async () => {
    await setUp((h) => {
      h.hasMenu.set(true);
      h.sort.set([{ columnId: 'title', direction: 'asc' }]);
    });
    cell(3, TITLE).focus();
    await press('{Shift>}{F10}{/Shift}');
    expect(item('Move row').getAttribute('aria-disabled')).toBe('true');
  });

  it('moves by the menu with keys alone', async () => {
    await setUp();
    cell(3, HANDLE).focus();
    await press('{Shift>}{F10}{/Shift}');
    await press('{Enter}');
    expect(line()).not.toBeNull();
    await press('{ArrowDown}{Enter}');
    expect(order()).toBe('acbde');
  });

  it('says on a card that it has a menu', async () => {
    await setUp((h) => h.cards.set(true));
    expect(cell(1, 0).getAttribute('aria-haspopup')).toBe('menu');
    host.moveRows.set(false);
    await settle();
    expect(cell(1, 0).hasAttribute('aria-haspopup')).toBe(false);
  });

  it('moves cards by their handle and by the menu', async () => {
    await setUp((h) => h.cards.set(true));
    await tap(handleOf(cell(1, 0))!);
    expect(line()).not.toBeNull();
    await press('{ArrowDown}{Enter}');
    expect(order()).toBe('bacde');
    expect(active()).toBe(cell(2, 0));
    await press('{Shift>}{F10}{/Shift}');
    item('Move row').click();
    await settle();
    await press('{End}{Enter}');
    expect(order()).toBe('bcdea');
    expect(findCell(1, 1)).toBeNull();
  });
});
