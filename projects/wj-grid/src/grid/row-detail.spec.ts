import { Component, computed, signal } from '@angular/core';
import { userEvent } from 'vitest/browser';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCellsChange,
  type WjGridColumn,
  WjGridRowDetail,
} from '@wojciechjablonski/grid-angular';
import { active, gridElement, liveRegionText, press, settle, useGrid } from './testing/grid-dom';

/* Rows that show more under them (#287), on a real grid. */

interface Order {
  readonly id: number;
  readonly name: string;
  readonly site: string;
  readonly people: number;
}

const orders = (count: number): readonly Order[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Order ${index + 1}`,
    site: index % 2 === 0 ? 'North' : 'South',
    people: index,
  }));

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Orders"
      cellSelection
      showFilterRow
      rowSelection="multiple"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [growWithRows]="grow()"
      [hasRowDetail]="hasDetail()"
      [rowGroupsOpenByDefault]="true"
      [rowId]="rowId"
      [rows]="rows()"
      [visibility]="hidden()"
      [style.height.rem]="grow() ? null : 30"
      [style.width.rem]="40"
      [(openRowDetails)]="open"
      [(quickFilter)]="quick"
      [(selectedKeys)]="selected"
      (apiReady)="api = $event"
      (cellsChange)="onCells($event)"
    >
      <ng-template let-order [wjGridRowDetail]="rows()">
        @if (kind() === 'form') {
          <label>Note <input class="note" /></label>
          @if (late()) {
            <input class="late" aria-label="Late" />
          }
          <button type="button" class="save">Save {{ order.name }}</button>
          <div [style.height.rem]="space()"></div>
        } @else {
          <p class="text" [style.height.rem]="height()">Lines of {{ order.name }}</p>
        }
      </ng-template>
    </wj-grid>
    <button type="button" class="after">After</button>
  `,
})
class DetailHost {
  readonly rows = signal<readonly Order[]>(orders(4));
  readonly rowId = (order: Order): number => order.id;
  readonly kind = signal<'text' | 'form'>('text');
  readonly late = signal(false);
  readonly columnWidth = signal<number | undefined>(undefined);
  readonly height = signal(4);
  /** Under the form, to make its detail taller than the grid. */
  readonly space = signal(0);
  readonly cards = signal(false);
  readonly grow = signal(false);
  readonly groupBy = signal<readonly string[]>([]);
  readonly hasDetail = signal<((order: Order) => boolean) | undefined>(undefined);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly hidden = signal<Readonly<Record<string, boolean>>>({});
  readonly quick = signal('');
  readonly selected = signal<readonly unknown[]>([]);
  readonly onCells = vi.fn<(change: WjGridCellsChange<Order>) => void>();
  api!: WjGridApi<Order>;
  readonly columns = computed<readonly WjGridColumn<Order>[]>(() => [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      editable: true,
      sortable: true,
      width: this.columnWidth(),
    },
    {
      id: 'site',
      header: 'Site',
      field: 'site',
      filterable: true,
      groupable: true,
      width: this.columnWidth(),
    },
    { id: 'people', header: 'People', field: 'people', type: 'number', hideable: true },
  ]);
}

let host: DetailHost;
let fixture: ComponentFixture<DetailHost>;

async function setUp(configure: (h: DetailHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(DetailHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await settle();
}

const details = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.row-detail'));
const detailCell = (row: number): HTMLElement =>
  gridElement().querySelector<HTMLElement>(`[data-wj-grid-detail][data-row="${row}"]`)!;
const rowElement = (row: number): HTMLElement =>
  gridElement().querySelector<HTMLElement>(`[data-wj-grid-cell][data-row="${row}"]`)!
    .parentElement!;
const cellAt = (row: number, column: number): HTMLElement =>
  gridElement().querySelector<HTMLElement>(
    `[data-wj-grid-cell][data-row="${row}"][data-col="${column}"]`,
  )!;
const toggleOf = (row: number): HTMLButtonElement | null =>
  rowElement(row).querySelector<HTMLButtonElement>('[data-wj-grid-detail-toggle]');
const topOf = (element: Element): number => element.getBoundingClientRect().top;
const scroller = (): HTMLElement => gridElement();

async function click(row: number): Promise<void> {
  toggleOf(row)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  toggleOf(row)!.click();
  await settle();
  await settle();
}

async function focusOn(element: HTMLElement): Promise<void> {
  element.focus();
  await settle();
}

describe('the detail of a row (#287)', () => {
  it('opens under its row and closes, by the button, and selects nothing', async () => {
    await setUp();
    expect(details()).toHaveLength(0);
    expect(cellAt(2, 0).getAttribute('aria-expanded')).toBe('false');
    await click(2);
    expect(host.open()).toEqual({ 2: true });
    expect(details()).toHaveLength(1);
    expect(details()[0].textContent).toContain('Lines of Order 2');
    expect(details()[0].previousElementSibling).toBe(rowElement(2));
    expect(topOf(rowElement(3))).toBeCloseTo(details()[0].getBoundingClientRect().bottom, 0);
    expect(cellAt(2, 0).getAttribute('aria-expanded')).toBe('true');
    expect(toggleOf(2)!.getAttribute('aria-expanded')).toBe('true');
    expect(toggleOf(2)!.getAttribute('aria-label')).toBe('Details of Order 2');
    expect(liveRegionText()).toContain('Details of Order 2 open');
    expect(active()).toBe(cellAt(2, 0));
    expect(host.selected()).toEqual([]);
    await click(2);
    expect(details()).toHaveLength(0);
    expect(host.open()).toEqual({ 2: false });
    expect(liveRegionText()).toContain('Details of Order 2 closed');
  });

  it('opens by Enter on the label cell only, and F2 still edits', async () => {
    await setUp();
    await focusOn(cellAt(1, 0));
    await press('{Enter}');
    expect(host.open()).toEqual({ 1: true });
    await press('{ArrowRight}');
    expect(active()).toBe(cellAt(1, 1));
    await press('{Enter}');
    expect(host.open()).toEqual({ 1: true });
    await press('{ArrowLeft}{F2}');
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
  });

  it('has a button only where the app says there is a detail', async () => {
    await setUp((h) => {
      h.hasDetail.set((order) => order.id !== 2);
      h.open.set({ 2: true, 3: true });
    });
    expect(toggleOf(2)).toBeNull();
    expect(cellAt(2, 0).getAttribute('aria-expanded')).toBeNull();
    expect(details()).toHaveLength(1);
    host.hasDetail.set(() => false);
    await settle();
    expect(details()).toHaveLength(0);
  });

  it('is a row with one named cell, and counts for ARIA alone', async () => {
    await setUp((h) => h.open.set({ 1: true, 3: true }));
    const table = gridElement().querySelector('.table')!;
    const indexes = Array.from(gridElement().querySelectorAll('.sizer > [role="row"]')).map((row) =>
      row.getAttribute('aria-rowindex'),
    );
    expect(indexes).toEqual(['3', '4', '5', '6', '7', '8']);
    expect(table.getAttribute('aria-rowcount')).toBe('8');
    expect(table.getAttribute('role')).toBe('grid');
    const cell = detailCell(1);
    expect(cell.getAttribute('role')).toBe('gridcell');
    expect(cell.getAttribute('aria-colspan')).toBe('3');
    expect(cell.getAttribute('aria-label')).toBe('Details of Order 1');
    const described = document.getElementById(cell.getAttribute('aria-describedby')!)!;
    expect(described.textContent).toContain('Lines of Order 1');
    host.kind.set('form');
    await settle();
    await focusOn(cell);
    await settle();
    expect(cell.getAttribute('aria-describedby')).toBeNull();
  });

  it('keeps its elements through new row objects and a sort', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 2: true });
    });
    const note = gridElement().querySelector<HTMLInputElement>('.note')!;
    note.value = 'typed';
    host.rows.update((rows) => rows.map((row) => ({ ...row, name: `${row.name}!` })));
    host.api.setState({ sort: [{ columnId: 'name', direction: 'desc' }] });
    await settle();
    expect(gridElement().querySelector('.note')).toBe(note);
    expect(details()[0].textContent).toContain('Save Order 2!');
    expect(details()[0].previousElementSibling).toBe(rowElement(3));
  });

  it('is as tall as its content, also later', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    const before = details()[0].offsetHeight;
    host.height.set(9);
    await settle();
    await settle();
    expect(details()[0].offsetHeight).toBe(before + 80);
    expect(topOf(rowElement(2))).toBeCloseTo(details()[0].getBoundingClientRect().bottom, 0);
    expect(rowElement(1).offsetHeight).toBe(rowElement(2).offsetHeight);
  });

  it('stays as wide as the grid while the columns scroll', async () => {
    await setUp((h) => {
      h.columnWidth.set(30);
      h.open.set({ 1: true });
    });
    const start = detailCell(1).getBoundingClientRect().left;
    scroller().scrollLeft = 300;
    await settle();
    expect(scroller().scrollLeft).toBe(300);
    expect(detailCell(1).getBoundingClientRect().left).toBeCloseTo(start, 0);
    const width = detailCell(1).getBoundingClientRect().width;
    expect(width).toBeLessThanOrEqual(gridElement().clientWidth + 1);
    expect(width).toBeGreaterThan(gridElement().clientWidth - 20);
  });

  it('is not shown for the row of a group, and is under rows in groups', async () => {
    await setUp((h) => {
      h.groupBy.set(['site']);
      h.open.set({ 1: true });
    });
    expect(gridElement().querySelector('.table')!.getAttribute('role')).toBe('treegrid');
    expect(details()).toHaveLength(1);
    expect(details()[0].getAttribute('aria-level')).toBe('2');
    expect(details()[0].getAttribute('aria-posinset')).toBeNull();
    await focusOn(cellAt(1, 0));
    await press('{Enter}');
    expect(details()).toHaveLength(0);
  });

  it('is measured in a grid that grows with its rows', async () => {
    await setUp((h) => {
      h.grow.set(true);
      h.height.set(20);
      h.open.set({ 2: true });
    });
    const last = rowElement(4).getBoundingClientRect();
    expect(gridElement().getBoundingClientRect().bottom).toBeGreaterThanOrEqual(last.bottom - 1);
    expect(topOf(rowElement(3))).toBeCloseTo(details()[0].getBoundingClientRect().bottom, 0);
  });
});

describe('the keyboard and the detail of a row (#287, D5, D7)', () => {
  it('goes through details up and down, in the same column', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    await focusOn(cellAt(1, 2));
    await press('{ArrowDown}');
    expect(active()).toBe(detailCell(1));
    await press('{ArrowLeft}{Home}');
    expect(active()).toBe(detailCell(1));
    await press('{ArrowDown}');
    expect(active()).toBe(cellAt(2, 2));
    await press('{ArrowUp}');
    expect(active()).toBe(detailCell(1));
    // The filter row is above the first row: it takes nothing from its detail.
    await press('{ArrowUp}');
    expect(active()).toBe(cellAt(1, 2));
  });

  it('is one tab stop', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 1: true });
    });
    await focusOn(cellAt(1, 0));
    await press('{ArrowDown}');
    expect(gridElement().querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    await press('{Tab}');
    expect(active()?.className).toBe('after');
    await press('{Shift>}{Tab}{/Shift}');
    expect(active()).toBe(detailCell(1));
  });

  it('is entered by Enter, crossed by Tab and left by Escape', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 1: true, 2: true });
    });
    await focusOn(detailCell(1));
    await press('{Enter}');
    expect(active()?.className).toBe('note');
    await press('ab{F2}{ArrowDown}');
    expect((active() as HTMLInputElement).value).toBe('ab');
    host.late.set(true);
    await settle();
    await press('{Tab}');
    expect(active()?.className).toBe('late');
    await press('{Tab}');
    expect(active()?.className).toBe('save');
    await press('{Escape}');
    expect(active()).toBe(detailCell(1));
    await press('{Tab}');
    expect(active()?.className).toBe('after');
  });

  it('stays entered when the column it was entered from is hidden', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 1: true });
    });
    await focusOn(cellAt(1, 2));
    await press('{ArrowDown}{Enter}');
    host.hidden.set({ people: false });
    await settle();
    expect(active().className).toBe('note');
    await press('{Tab}');
    expect(active().className).toBe('save');
    await press('{Escape}');
    expect(active()).toBe(detailCell(1));
  });

  it('goes back to its cell by Shift+Tab, and out of the grid after its last control', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 1: true, 2: true });
    });
    await focusOn(detailCell(1));
    await press('{Enter}{Shift>}{Tab}{/Shift}');
    expect(active()).toBe(detailCell(1));
    await press('{Enter}{Tab}{Tab}');
    expect(active()?.className).toBe('after');
  });

  it('gets the focus by a press on its text, and selects nothing', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    await userEvent.click(gridElement().querySelector('.text')!);
    expect(active()).toBe(detailCell(1));
    expect(host.selected()).toEqual([]);
  });

  it('is counted by no page', async () => {
    await setUp((h) => {
      h.rows.set(orders(100));
      h.open.set({ 2: true, 3: true });
    });
    await focusOn(cellAt(1, 0));
    await press('{Control>}{End}{/Control}');
    expect(active()).toBe(cellAt(100, 2));
    await press('{Control>}{Home}{/Control}{ArrowDown}{PageDown}');
    const row = Number(active().dataset['row']);
    expect(active().dataset['wjGridCell']).toBeDefined();
    expect(row).toBeGreaterThan(2);
    expect(row).toBeLessThan(8);
  });

  it('gives the focus to its row when it closes', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.open.set({ 2: true });
    });
    await focusOn(cellAt(2, 1));
    await press('{ArrowDown}{Enter}');
    expect(active()?.className).toBe('note');
    host.open.set({});
    await settle();
    expect(active()).toBe(cellAt(2, 1));
  });

  it('leaves the focus on another row when a filter leaves its row out', async () => {
    await setUp((h) => h.open.set({ 2: true }));
    await focusOn(detailCell(2));
    host.quick.set('North');
    await settle();
    expect(details()).toHaveLength(0);
    expect(active().dataset['wjGridCell']).toBeDefined();
  });

  it('is found again when its row moves, and left when its group closes', async () => {
    await setUp((h) => h.open.set({ 2: true }));
    await focusOn(detailCell(2));
    host.rows.update((rows) => [...rows].reverse());
    await settle();
    expect(active()).toBe(detailCell(3));
    host.groupBy.set(['site']);
    await settle();
    expect(active()?.textContent).toContain('Lines of Order 2');
    host.api.closeAllRowGroups();
    await settle();
    expect(active()?.textContent).toContain('South');
  });

  it('acts on no cell: nothing is selected, marked, copied or edited from it', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    await focusOn(detailCell(1));
    await press(' ');
    await press('{Shift>}{ArrowDown}{/Shift}');
    await press('{Delete}x');
    expect(host.selected()).toEqual([]);
    expect(host.onCells).not.toHaveBeenCalled();
    expect(gridElement().querySelector('[data-wj-grid-range]')).toBeNull();
    detailCell(1).querySelector<HTMLElement>('.text')!.click();
    expect(host.selected()).toEqual([]);
  });

  it('is stepped over by a range', async () => {
    await setUp((h) => h.open.set({ 1: true }));
    await focusOn(cellAt(1, 1));
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(active()).toBe(cellAt(2, 1));
    expect(gridElement().querySelectorAll('[data-wj-grid-range]')).toHaveLength(2);
  });
});

describe('scrolling and the details of rows (#287, D3 to D5)', () => {
  const isInView = (element: Element): boolean => {
    const box = element.getBoundingClientRect();
    const view = scroller().getBoundingClientRect();
    const header = gridElement().querySelector('.stuck-top')!.getBoundingClientRect();
    return box.top >= header.bottom - 1 && box.bottom <= view.bottom + 1;
  };

  it('shows the detail the user opens at the end of the view', async () => {
    await setUp((h) => h.rows.set(orders(100)));
    const last = [...gridElement().querySelectorAll<HTMLElement>('.sizer > .row')]
      .filter(isInView)
      .at(-1)!;
    const row = Number(last.querySelector<HTMLElement>('[data-row]')!.dataset['row']);
    await click(row);
    await expect.poll(() => isInView(details()[0])).toBe(true);
    expect(isInView(rowElement(row))).toBe(true);
  });

  it('keeps the row the user pressed when another detail closes above it', async () => {
    await setUp((h) => {
      h.rows.set(orders(100));
      h.open.set({ 1: true });
      h.height.set(15);
    });
    scroller().scrollTop = 300;
    await settle();
    await focusOn(cellAt(4, 0));
    await settle();
    const before = topOf(rowElement(4));
    host.open.set({ 4: true });
    await settle();
    await settle();
    expect(topOf(rowElement(4))).toBeCloseTo(before, 0);
  });

  it('shows the row again when a detail closes from its end', async () => {
    await setUp((h) => {
      h.rows.set(orders(100));
      h.open.set({ 2: true });
      h.height.set(60);
    });
    await focusOn(detailCell(2));
    scroller().scrollTop = 700;
    await settle();
    host.open.set({});
    await settle();
    await settle();
    expect(active()).toBe(cellAt(2, 0));
    expect(isInView(cellAt(2, 0))).toBe(true);
  });

  it('shows the row again when its form is saved and closed at once, from its end', async () => {
    await setUp((h) => {
      h.rows.set(orders(100));
      h.open.set({ 2: true });
      h.height.set(60);
    });
    await focusOn(detailCell(2));
    scroller().scrollTop = 700;
    await settle();
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, name: 'Saved' } : row)));
    host.open.set({});
    await settle();
    await settle();
    expect(active()).toBe(cellAt(2, 0));
    expect(isInView(cellAt(2, 0))).toBe(true);
  });

  it.each(['{ArrowUp}', '{PageUp}'])('comes back by %s from far away in one press', async (key) => {
    await setUp((h) => {
      h.rows.set(orders(200));
      h.open.set({ 5: true });
    });
    await focusOn(cellAt(5, 0));
    await press('{ArrowDown}');
    scroller().scrollTop = 6000;
    await settle();
    await press(key);
    await settle();
    expect(active().dataset['wjGridCell']).toBeDefined();
    expect(Number(active().dataset['row'])).toBeLessThanOrEqual(5);
    expect(isInView(active())).toBe(true);
  });

  it('scrolls a detail taller than the view before it leaves it', async () => {
    await setUp((h) => {
      h.rows.set(orders(100));
      h.open.set({ 1: true });
      h.height.set(60);
    });
    await focusOn(cellAt(1, 0));
    await press('{ArrowDown}');
    expect(active()).toBe(detailCell(1));
    const tops = [scroller().scrollTop];
    for (let count = 0; count < 10 && active() === detailCell(1); count++) {
      await press('{ArrowDown}');
      await settle();
      tops.push(scroller().scrollTop);
    }
    expect(tops.length).toBeGreaterThan(2);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(active()).toBe(cellAt(2, 0));
    await press('{ArrowUp}');
    expect(active()).toBe(detailCell(1));
    await press('{PageUp}');
    expect(active()).toBe(detailCell(1));
  });

  it('keeps a detail with the focus drawn, out of the way, when it is scrolled away', async () => {
    await setUp((h) => {
      h.rows.set(orders(200));
      h.open.set({ 1: true });
    });
    await focusOn(detailCell(1));
    scroller().scrollTop = 4000;
    await settle();
    await settle();
    expect(active()).toBe(detailCell(1));
    const inView = [...gridElement().querySelectorAll('.sizer > .row:not(.detached)')];
    const offsets = inView.map(topOf);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(details()[0].getBoundingClientRect().bottom).toBeLessThan(topOf(inView[0]));
  });
});

describe('the detail of a card (#287, D9)', () => {
  it('opens by Enter and by its button, and Down goes to it', async () => {
    await setUp((h) => h.cards.set(true));
    await focusOn(cellAt(1, 0));
    await press('{Enter}');
    expect(host.open()).toEqual({ 1: true });
    await settle();
    expect(cellAt(1, 0).getAttribute('aria-expanded')).toBe('true');
    expect(detailCell(1).getAttribute('aria-colspan')).toBeNull();
    await press('{ArrowDown}');
    expect(active()).toBe(detailCell(1));
    await press('{ArrowDown}');
    expect(active()).toBe(cellAt(2, 0));
    await click(1);
    expect(details()).toHaveLength(0);
  });

  it('keeps the user on the row when a table with an active detail becomes cards', async () => {
    await setUp((h) => h.open.set({ 2: true }));
    await focusOn(cellAt(2, 2));
    await press('{ArrowDown}');
    host.cards.set(true);
    await settle();
    await settle();
    expect(active()).toBe(detailCell(2));
    host.cards.set(false);
    await settle();
    await press('{ArrowUp}');
    expect(active()).toBe(cellAt(2, 2));
  });
});

describe('the focus that goes from a header into a detail (#789, D8)', () => {
  it('shows a button half under the header, in a detail taller than the grid', async () => {
    await setUp((h) => {
      h.kind.set('form');
      h.space.set(60);
      h.open.set({ 1: true });
    });
    await focusOn(gridElement().querySelector<HTMLElement>('[role=columnheader]')!);
    const save = details()[0].querySelector<HTMLElement>('.save')!;
    const line = (): number =>
      gridElement().querySelector('.header-rows')!.getBoundingClientRect().bottom;
    scroller().scrollTop += topOf(save) + save.offsetHeight / 2 - line();
    await settle();
    expect(topOf(save)).toBeLessThan(line());

    await focusOn(save);

    expect(active()).toBe(save);
    expect(topOf(save)).toBeGreaterThanOrEqual(line() - 1);
  });
});
