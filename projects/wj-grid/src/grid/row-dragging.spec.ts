import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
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
  findItem,
  frames,
  gridElement,
  liveRegionText,
  pointerOn,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { MOUSE, middle, mouseDown, moveTo, release } from './testing/mouse';
import { finishGlides } from './testing/transitions';

/* Rows dragged by their handle (#289, D8), on a real grid. */

interface Task {
  readonly id: string;
  readonly title: string;
}

const task = (id: string): Task => ({ id, title: `Task ${id}` });
const TOUCH = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true };

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Tasks"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns"
      [moveRows]="moveRows()"
      [rowFilter]="filter()"
      [rowId]="rowId"
      [rowSelection]="selection()"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="20"
      [style.width.rem]="40"
      [(selectedKeys)]="selected"
      (apiReady)="api = $event"
      (rowsMove)="onMove($event)"
    >
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()"><p style="height: 6rem">Detail</p></ng-template>
      }
    </wj-grid>
  `,
})
class TasksHost {
  readonly rows = signal<readonly Task[]>(Array.from('abcde', task));
  readonly moveRows = signal(true);
  readonly cards = signal(false);
  readonly hasDetails = signal(false);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly rowId = (row: Task): string => row.id;
  readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'title', header: 'Title', field: 'title', rowHeader: true, sortable: true },
  ];
  readonly filter = signal<((row: Task) => boolean) | undefined>(undefined);
  api!: WjGridApi<Task>;
  readonly moves: string[] = [];

  onMove(move: WjGridRowsMove<Task>): void {
    const moved = move.rows.map(({ id }) => id).join('');
    this.moves.push(`${moved} ${move.side} ${move.anchor?.id}`);
    this.rows.update((rows) => wjGridMoveRows(rows, move));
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
const handle = (row: number): HTMLElement =>
  cell(row, 0).querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;

/** A point of a cell: near its top, or its bottom. */
function pointOn(at: HTMLElement, half: 'upper' | 'lower'): { clientX: number; clientY: number } {
  const box = at.getBoundingClientRect();
  const clientY = box.top + box.height * (half === 'upper' ? 0.2 : 0.8);
  return { clientX: box.left + box.width / 2, clientY };
}

async function drag(from: HTMLElement, to: HTMLElement, half: 'upper' | 'lower'): Promise<void> {
  finishGlides();
  mouseDown(from);
  await moveTo(pointOn(to, half));
}

describe('moveRows: dragging (#289, D8)', () => {
  it('moves a row where the button is let go, by the half of the row there', async () => {
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    expect(line()).not.toBeNull();
    expect(host.moves).toEqual([]);
    await release();
    expect(host.moves).toEqual(['a after c']);
    expect(order()).toBe('bcade');
    expect(line()).toBeNull();
    expect(active()).toBe(cell(4, 0));
    await drag(handle(6), cell(3, 1), 'upper');
    await release();
    expect(order()).toBe('becad');
  });

  it('starts no move mode by the click that ends the drag', async () => {
    await setUp();
    const from = handle(2);
    await drag(from, cell(4, 1), 'lower');
    await release();
    from.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await settle();
    expect(line()).toBeNull();
  });

  it('stays a click while the pointer moves less than the threshold', async () => {
    await setUp();
    const at = middle(handle(2));
    mouseDown(handle(2));
    await moveTo({ ...at, clientY: at.clientY + 2 });
    expect(line()).toBeNull();
    await release();
    expect(host.moves).toEqual([]);
  });

  it('gives up by Escape, and tells the app nothing where it started', async () => {
    fakeDelays();
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    await press('{Escape}');
    expect(line()).toBeNull();
    await release();
    await drag(handle(2), cell(3, 1), 'lower');
    await moveTo(pointOn(cell(2, 1), 'upper'));
    await release();
    expect(host.moves).toEqual([]);
    await elapse();
    expect(liveRegionText()).toContain('Task a not moved');
  });

  it('takes the selected rows along', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['a', 'c']);
    });
    await drag(handle(4), cell(6, 1), 'lower');
    await release();
    expect(host.moves).toEqual(['ac after e']);
    expect(host.selected()).toEqual(['a', 'c']);
  });

  it('does not start under a sort', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'title', direction: 'asc' }]));
    await drag(handle(2), cell(4, 1), 'lower');
    expect(line()).toBeNull();
    await release();
    expect(host.moves).toEqual([]);
  });

  it('counts the open detail of a row as after it', async () => {
    await setUp((h) => h.hasDetails.set(true));
    cell(3, 1).querySelector<HTMLElement>('[data-wj-grid-detail-toggle]')!.click();
    await settle();
    const detail = gridElement().querySelector<HTMLElement>('.row-detail')!;
    // The detail is a row too: d is the sixth.
    await drag(handle(6), detail, 'upper');
    await release();
    expect(host.moves).toEqual(['d before c']);
  });

  it('scrolls at the edge, up and down only', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 200 }, (_, index) => task(`n${index}`))));
    const box = gridElement().getBoundingClientRect();
    mouseDown(handle(2));
    await moveTo({ clientX: box.right - 1, clientY: box.bottom - 1 });
    await frames(20);
    expect(gridElement().scrollTop).toBeGreaterThan(0);
    expect(gridElement().scrollLeft).toBe(0);
    await release();
    expect(host.moves).toHaveLength(1);
  });

  it('goes beyond the first rows, where Escape still gives up', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 200 }, (_, index) => task(`n${index}`))));
    const grid = gridElement();
    const box = grid.getBoundingClientRect();
    const middleOfGrid = { clientX: box.left + 100, clientY: box.top + box.height / 2 };
    mouseDown(handle(2));
    await moveTo(middleOfGrid);
    grid.scrollTop = 2400;
    await frames(3);
    await settle();
    await press('{Escape}');
    expect(line()).toBeNull();
    await release();
    expect(host.moves).toEqual([]);
    grid.scrollTop = 0;
    await settle();
    mouseDown(handle(2));
    await moveTo(middleOfGrid);
    grid.scrollTop = 2400;
    await frames(3);
    await release();
    expect(host.rows().findIndex(({ id }) => id === 'n0')).toBeGreaterThan(50);
  });

  it('commits where the pointer was last, before the next frame', async () => {
    await setUp();
    await drag(handle(2), cell(3, 1), 'lower');
    pointerOn(document.body, 'pointermove', {
      ...MOUSE,
      ...pointOn(cell(5, 1), 'lower'),
      buttons: 1,
    });
    await release();
    expect(host.moves).toEqual(['a after d']);
  });

  it('says that the row moved', async () => {
    fakeDelays();
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    await release();
    await elapse();
    expect(liveRegionText()).toContain('Task a moved');
  });

  it('starts from move mode too, and takes its place', async () => {
    await setUp();
    cell(2, 0).focus();
    await press('{Enter}{End}');
    await drag(handle(3), cell(4, 1), 'lower');
    await release();
    expect(host.moves).toEqual(['b after c']);
    expect(line()).toBeNull();
  });

  it.each<[string, () => void]>([
    ['a sort comes', () => host.sort.set([{ columnId: 'title', direction: 'desc' }])],
    ['a filter hides the row', () => host.filter.set((row) => row.id !== 'a')],
  ])('ends when %s', async (_, change) => {
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    change();
    await settle();
    await frames(2);
    expect(line()).toBeNull();
    await release();
    expect(host.moves).toEqual([]);
  });

  it('goes on when the row beside the place goes', async () => {
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    host.rows.set(Array.from('abde', task));
    await settle();
    await frames(2);
    await release();
    expect(host.moves).toEqual(['a after d']);
  });

  it.each<[string, () => void]>([
    ['cards come', () => host.cards.set(true)],
    ['the app sets a state', () => host.api.setState({})],
  ])('ends without a word when %s', async (_, change) => {
    fakeDelays();
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    change();
    await settle();
    await elapse();
    expect(line()).toBeNull();
    expect(liveRegionText()).not.toContain('not moved');
    await release();
    expect(host.moves).toEqual([]);
  });

  it('leaves nothing behind when the grid goes', async () => {
    const fixture = TestBed.createComponent(TasksHost);
    useGrid(fixture);
    host = fixture.componentInstance;
    await settle();
    await drag(handle(2), cell(4, 1), 'lower');
    fixture.destroy();
    pointerOn(document.body, 'pointerup', { ...MOUSE, buttons: 0 });
    expect(host.moves).toEqual([]);
  });

  it('ends when a row that moves goes', async () => {
    await setUp();
    await drag(handle(2), cell(4, 1), 'lower');
    host.rows.set(Array.from('bcde', task));
    await settle();
    await frames(2);
    expect(line()).toBeNull();
    await release();
    expect(host.moves).toEqual([]);
  });

  it('moves a card', async () => {
    await setUp((h) => h.cards.set(true));
    await drag(handle(1), cell(2, 0), 'lower');
    await release();
    expect(order()).toBe('bacde');
    expect(active()).toBe(cell(2, 0));
  });
});

describe('moveRows: dragging with a finger (#289, D8)', () => {
  const touchDown = (target: HTMLElement): void =>
    void pointerOn(target, 'pointerdown', {
      ...TOUCH,
      ...middle(target),
      button: 0,
      buttons: 1,
    });
  const touchMove = async (to: { clientX: number; clientY: number }): Promise<void> => {
    pointerOn(document.body, 'pointermove', { ...TOUCH, ...to, buttons: 1 });
    await frames(2);
    await settle();
  };

  it('drags from the handle, which takes no scroll, and outlives the capture it had', async () => {
    await setUp();
    const from = handle(2);
    expect(getComputedStyle(from).touchAction).toBe('none');
    touchDown(from);
    await touchMove(pointOn(cell(4, 1), 'lower'));
    pointerOn(from, 'lostpointercapture', TOUCH);
    await settle();
    expect(line()).not.toBeNull();
    pointerOn(document.body, 'pointerup', { ...TOUCH, buttons: 0 });
    await settle();
    expect(order()).toBe('bcade');
  });

  it('takes a tap that wobbles for a tap, and a hold for a hold', async () => {
    fakeDelays();
    await setUp();
    const from = handle(2);
    const at = middle(from);
    touchDown(from);
    await touchMove({ ...at, clientY: at.clientY + 6 });
    expect(line()).toBeNull();
    pointerOn(document.body, 'pointerup', { ...TOUCH, buttons: 0 });
    from.click();
    await settle();
    expect(line()).not.toBeNull();
    await press('{Escape}');
    touchDown(from);
    await touchMove({ ...at, clientY: at.clientY + 6 });
    await vi.advanceTimersByTimeAsync(600);
    await settle();
    expect(findItem('Move row')).toBeDefined();
  });

  it('lets a finger scroll from a handle that cannot drag', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'title', direction: 'asc' }]));
    expect(getComputedStyle(handle(2)).touchAction).toBe('auto');
  });

  it('gives up when the pointer is lost', async () => {
    await setUp();
    touchDown(handle(2));
    await touchMove(pointOn(cell(4, 1), 'lower'));
    pointerOn(gridElement(), 'lostpointercapture', TOUCH);
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('does not drag from the rest of the row', async () => {
    await setUp();
    touchDown(cell(2, 1));
    await touchMove(pointOn(cell(4, 1), 'lower'));
    expect(line()).toBeNull();
  });

  it('opens the menu when the finger is held, and drags no more', async () => {
    fakeDelays();
    await setUp();
    touchDown(handle(2));
    await vi.advanceTimersByTimeAsync(600);
    await settle();
    expect(findItem('Move row')).toBeDefined();
    await touchMove(pointOn(cell(4, 1), 'lower'));
    expect(line()).toBeNull();
  });
});
