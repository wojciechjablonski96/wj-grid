import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  WjGrid,
  WjGridClass,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { MeasuredRow } from './measured-row';
import {
  active,
  cell,
  dataCells,
  findCell,
  gridElement,
  headerCell,
  pointer,
  press,
  scrollInline,
  settle,
  useGrid,
} from './testing/grid-dom';
import { middle } from './testing/mouse';
import { Person, people } from './testing/people';

/*
 * Pinned rows (#270, PR 2 and PR 3) in a real browser: the top rows under the header, the bottom
 * rows at the bottom of the scrolling box, their logical rows, focus, reveal, heights and styles.
 * The grid is 27.5 rem = 440 px tall with one header row and no frame, as the heights here are to
 * the pixel; comfortable rows are 2.5 rem = 40 px. With two top rows, 100 data rows and one bottom
 * row, the logical rows are 0 (header), 1–2 (top), 3–102 (data) and 103 (bottom); `aria-rowindex`
 * is one more.
 */

const FIRST_TOP = 2;
const FIRST_DATA = 4;
const LAST_DATA = 103;
const BOTTOM = 104;

function total(id: number, name: string): Person {
  return { id, name, age: 1000 + id, city: '' };
}

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #actions let-row="row">
      <button type="button" class="edit">Edit {{ row.name }}</button>
    </ng-template>
    <wj-grid
      ariaLabel="People"
      style="--wj-grid-frame: 0"
      [style.height.rem]="height()"
      [style.width.rem]="width()"
      [columns]="withActions() ? columnsWithActions() : columns()"
      [columnGroups]="groups()"
      [rows]="rows()"
      [pinnedTopRows]="top()"
      [pinnedBottomRows]="bottom()"
      [rowId]="rowId"
      [loading]="loading()"
      [error]="error()"
      [striped]="striped()"
      [growWithRows]="grow()"
      [reorderColumns]="reorder()"
      [rowMinHeight]="rowMinHeight()"
      [rowClass]="rowClass()"
      [cellClass]="cellClass()"
      [rowSelection]="selection()"
      [(sort)]="sort"
      [(widths)]="widths"
      [(visibility)]="visibility"
    />
    <p id="outside">Outside</p>
  `,
})
class PinnedHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ]);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal<readonly Person[]>(people(100));
  readonly top = signal<readonly Person[]>([total(-1, 'Target'), total(-2, 'Budget')]);
  readonly bottom = signal<readonly Person[]>([total(-3, 'Total')]);
  readonly rowId = (row: Person): number => row.id;
  readonly height = signal<number | null>(27.5);
  readonly width = signal<number | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly striped = signal(false);
  readonly grow = signal(false);
  readonly reorder = signal(false);
  readonly withActions = signal(false);
  readonly selection = signal<'multiple' | undefined>(undefined);
  readonly rowMinHeight = signal<((row: Person) => number) | undefined>(undefined);
  readonly rowClass = signal<((row: Person, index: number) => WjGridClass) | undefined>(undefined);
  readonly cellClass = signal<
    ((value: unknown, row: Person, column: WjGridColumn<Person>) => WjGridClass) | undefined
  >(undefined);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  private readonly actions = viewChild.required<TemplateRef<never>>('actions');
  columnsWithActions(): readonly WjGridColumn<Person>[] {
    return [
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'actions', header: 'Actions', cell: this.actions() as never },
    ];
  }
}

let fixture: ComponentFixture<PinnedHost>;
let host: PinnedHost;
let grid: HTMLElement;

async function setUp(configure: (h: PinnedHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(PinnedHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function topBlock(): HTMLElement | null {
  return grid.querySelector<HTMLElement>('.pinned-rows.top');
}

function bottomBlock(): HTMLElement | null {
  return grid.querySelector<HTMLElement>('.pinned-rows.bottom');
}

function headerBlock(): HTMLElement {
  return grid.querySelector<HTMLElement>('.header-rows')!;
}

function row(ariaRowIndex: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`[role=row][aria-rowindex="${ariaRowIndex}"]`)!;
}

/** The first cell texts of the rows of `block`, in order. */
function namesIn(block: HTMLElement | null): string[] {
  return Array.from(block?.querySelectorAll('[role=row]') ?? [], (element) =>
    element.querySelector('[data-col="0"]')!.textContent!.trim(),
  );
}

function rect(element: Element): DOMRect {
  return element.getBoundingClientRect();
}

function heightOf(element: Element): number {
  return rect(element).height;
}

/** The host's content box bottom, in viewport px. */
function contentBottom(): number {
  return rect(grid).top + grid.clientTop + grid.clientHeight;
}

function paddingTop(): number {
  return parseFloat(getComputedStyle(grid).scrollPaddingTop) || 0;
}

function paddingBottom(): number {
  return parseFloat(getComputedStyle(grid).scrollPaddingBottom) || 0;
}

async function focusCell(target: HTMLElement): Promise<void> {
  await userEvent.click(target);
  await settle();
}

/**
 * A real click where a stuck cell is seen. `focusCell` would scroll to it first in WebKit, where
 * Playwright takes it to be where it would be without `position: sticky`.
 */
async function clickInPlace(target: HTMLElement): Promise<void> {
  const at = middle(target);
  const from = rect(document.body);
  await userEvent.click(document.body, {
    position: { x: at.clientX - from.left, y: at.clientY - from.top },
  });
  await settle();
  expect(active()).toBe(target);
}

async function scrollTo(top: number): Promise<void> {
  grid.scrollTop = top;
  grid.dispatchEvent(new Event('scroll'));
  await settle();
}

/** `aria-rowindex` of the row of the focused cell. */
function focusedRow(): number {
  return Number(active().closest('[role=row]')?.getAttribute('aria-rowindex'));
}

function pinColumn(h: PinnedHost, id: string): void {
  h.columns.update((columns) =>
    columns.map((column) => (column.id === id ? { ...column, pinned: 'start' as const } : column)),
  );
}

/** The mouse away from the grid, so no row is hovered. */
async function mouseAway(): Promise<void> {
  await userEvent.hover(document.getElementById('outside')!);
}

/** A cell, wrapped and narrow, that makes the rows sized by their content (#268). */
function withWrappedCity(h: PinnedHost): void {
  h.columns.update((columns) =>
    columns.map((column) => (column.id === 'city' ? { ...column, wrap: true, width: 6 } : column)),
  );
}

describe('WjGrid pinned rows: rendering (#270, D2, D4, G3)', () => {
  it('renders the pinned rows in their rowgroups, in order, unsorted after a sort', async () => {
    await setUp();

    expect(namesIn(topBlock())).toEqual(['Target', 'Budget']);
    expect(namesIn(bottomBlock())).toEqual(['Total']);
    expect(topBlock()!.getAttribute('role')).toBe('rowgroup');
    expect(bottomBlock()!.getAttribute('role')).toBe('rowgroup');

    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await settle();

    expect(namesIn(topBlock())).toEqual(['Target', 'Budget']);
    expect(row(FIRST_DATA).textContent).toContain('P99');
  });

  it('renders no pinned row while empty, loading with no data rows, or in error', async () => {
    await setUp((h) => h.rows.set([]));
    expect(topBlock()).toBeNull();
    expect(bottomBlock()).toBeNull();

    host.loading.set(true);
    await settle();
    expect(topBlock()).toBeNull();
    expect(bottomBlock()).toBeNull();

    host.loading.set(false);
    host.rows.set(people(5));
    host.error.set(true);
    await settle();
    expect(topBlock()).toBeNull();
    expect(bottomBlock()).toBeNull();
  });

  it('counts the pinned rows in aria-rowcount and numbers every row in visual order', async () => {
    await setUp();
    const table = grid.querySelector('[role=grid]')!;

    expect(table.getAttribute('aria-rowcount')).toBe(String(BOTTOM));
    expect(namesIn(topBlock()).length).toBe(2);
    expect(row(FIRST_TOP).textContent).toContain('Target');
    expect(row(FIRST_TOP + 1).textContent).toContain('Budget');
    expect(row(FIRST_DATA).textContent).toContain('P0');
    expect(row(BOTTOM).textContent).toContain('Total');
    expect(cell(BOTTOM, 0).dataset['row']).toBe(String(BOTTOM - 1));
  });

  it('counts the header rows only in error, and keeps focus in the column of a total', async () => {
    await setUp();
    await focusCell(cell(BOTTOM, 1));
    const table = grid.querySelector('[role=grid]')!;

    host.error.set(true);
    await settle();
    expect(table.getAttribute('aria-rowcount')).toBe('1');

    expect(active().getAttribute('role')).toBe('columnheader');

    host.error.set(false);
    await settle();
    expect(table.getAttribute('aria-rowcount')).toBe(String(BOTTOM));
    expect(active().getAttribute('role')).toBe('columnheader');
    expect(active().dataset['col']).toBe('1');
  });

  it('moves focus from a total to the header when the data rows are emptied', async () => {
    await setUp();
    await focusCell(cell(FIRST_TOP, 2));

    host.rows.set([]);
    await settle();

    expect(active().getAttribute('role')).toBe('columnheader');
    expect(active().dataset['col']).toBe('2');
  });

  it('measures the data rows only (G6)', async () => {
    await setUp();
    const measured = fixture.debugElement.queryAll(By.directive(MeasuredRow));

    expect(measured.length).toBe(grid.querySelectorAll('.sizer > [role=row]').length);
    expect(measured.length).toBeGreaterThan(0);
    expect(measured.some((element) => element.nativeElement.closest('.pinned-rows'))).toBe(false);
  });
});

describe('WjGrid pinned rows: roles (#270)', () => {
  /** Rowgroups hold only rows, rows only cells: what axe's required children and parent check. */
  function expectWellFormedRoles(): void {
    const groups = grid.querySelectorAll('[role=rowgroup]');
    expect(groups.length).toBeGreaterThan(0);
    for (const group of Array.from(groups)) {
      for (const child of Array.from(group.children)) {
        expect(child.getAttribute('role')).toBe('row');
      }
    }
    for (const element of Array.from(grid.querySelectorAll('[role=row]'))) {
      expect(element.parentElement!.getAttribute('role')).toBe('rowgroup');
      for (const child of Array.from(element.children)) {
        const role = child.getAttribute('role');
        const hidden = child.getAttribute('aria-hidden') === 'true';
        expect(hidden || ['gridcell', 'rowheader', 'columnheader'].includes(role!)).toBe(true);
      }
    }
  }

  it('keeps rows in rowgroups and cells in rows, with and without pinned rows', async () => {
    await setUp();
    expectWellFormedRoles();

    host.top.set([]);
    host.bottom.set([]);
    await settle();
    expectWellFormedRoles();
  });
});

describe('WjGrid pinned rows: columns (#270, D10, CUJ 1, G2)', () => {
  it('follows a resize, a hide and a pinned column', async () => {
    await setUp();

    host.widths.set({ name: 14 });
    host.visibility.set({ city: false });
    pinColumn(host, 'age');
    await settle();

    // The pinned Age comes first, then Name; City is hidden.
    const name = Number(headerCell('Name').dataset['col']);
    expect(name).toBe(1);
    expect(rect(cell(BOTTOM, name)).width).toBeCloseTo(rect(headerCell('Name')).width, 0);
    expect(findCell(BOTTOM, 2)).toBeNull();
    expect(findCell(FIRST_TOP, 2)).toBeNull();
    expect(cell(BOTTOM, 0).dataset['pin']).toBe('start');
    expect(cell(FIRST_TOP, 0).classList).toContain('stuck');
  });

  it('follows the column window', async () => {
    await setUp((h) => {
      h.width.set(30);
      h.columns.set(
        Array.from({ length: 30 }, (_, index) => ({
          id: `c${index}`,
          header: `C${index}`,
          value: (person: Person) => `${person.name}-${index}`,
          width: 8,
        })),
      );
    });

    await scrollInline(1600);

    expect(dataCells(FIRST_TOP)).toEqual(dataCells(FIRST_DATA));
    expect(dataCells(BOTTOM)).toEqual(dataCells(FIRST_DATA));
    expect(dataCells(BOTTOM)).toContain(15);
    expect(dataCells(BOTTOM).length).toBeLessThan(30);
  });

  it('fits a column to a total wider than its data', async () => {
    await setUp((h) => h.bottom.set([total(-3, 'A total whose label is far too long for it')]));
    const handle = headerCell('Name').querySelector<HTMLElement>('.resize-handle')!;

    for (let i = 0; i < 2; i++) {
      const x = rect(handle).left + 2;
      pointer(handle, 'pointerdown', x);
      pointer(handle, 'pointerup', x);
      handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: i + 1 }));
    }
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();

    const label = cell(BOTTOM, 0);
    expect(host.widths()['name']).toBeGreaterThan(10);
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
  });
});

describe('WjGrid pinned rows: stuck blocks (#270, D3, G1)', () => {
  async function expectStuckInTheMiddle(): Promise<void> {
    await scrollTo(grid.scrollHeight / 2);

    expect(rect(topBlock()!).top).toBeCloseTo(rect(headerBlock()).bottom, 0);
    expect(rect(bottomBlock()!).bottom).toBeCloseTo(contentBottom(), 0);
  }

  it('sticks both blocks with fixed rows', async () => {
    await setUp();
    await expectStuckInTheMiddle();
  });

  it('sticks both blocks with rows of a given height', async () => {
    await setUp((h) => h.rowMinHeight.set((person) => (person.id % 3 === 0 ? 4 : 2.5)));
    await expectStuckInTheMiddle();
  });

  it('sticks both blocks with rows sized by their content', async () => {
    await setUp(withWrappedCity);
    await expectStuckInTheMiddle();
  });

  it('puts the bottom row right after the last of three data rows', async () => {
    await setUp((h) => h.rows.set(people(3)));

    expect(rect(bottomBlock()!).top).toBeCloseTo(rect(row(FIRST_DATA + 2)).bottom, 0);
  });

  it('sticks neither block when the grid grows with its rows', async () => {
    await setUp((h) => {
      h.height.set(null);
      h.grow.set(true);
      h.rows.set(people(10));
    });

    expect(getComputedStyle(grid.querySelector('.stuck-top')!).position).not.toBe('sticky');
    expect(getComputedStyle(bottomBlock()!).position).not.toBe('sticky');
    // Nor do they take the stuck rows' scroll margin, which would act on the page (D9).
    expect(getComputedStyle(cell(FIRST_TOP, 0)).scrollMarginTop).toBe('0px');
    expect(getComputedStyle(cell(BOTTOM - 90, 0)).scrollMarginBottom).toBe('0px');
  });
});

describe('WjGrid pinned rows: scroll padding (#270, D8, G4)', () => {
  it('sets the padding to the stuck blocks and keeps a focused data row clear of them', async () => {
    await setUp();
    await focusCell(cell(FIRST_DATA, 0));

    expect(paddingTop()).toBeCloseTo(heightOf(headerBlock()) + heightOf(topBlock()!), 0);
    expect(paddingBottom()).toBeCloseTo(heightOf(bottomBlock()!), 0);

    await focusCell(cell(BOTTOM, 0));
    await press('{ArrowUp}');
    expect(focusedRow()).toBe(LAST_DATA);
    expect(rect(row(LAST_DATA)).bottom).toBeLessThanOrEqual(rect(bottomBlock()!).top + 1);

    await focusCell(cell(FIRST_TOP + 1, 0));
    await press('{ArrowDown}');
    expect(focusedRow()).toBe(FIRST_DATA);
    expect(rect(row(FIRST_DATA)).top).toBeGreaterThanOrEqual(rect(topBlock()!).bottom - 1);
  });

  it('pads by the header block alone with no pinned rows', async () => {
    await setUp((h) => {
      h.top.set([]);
      h.bottom.set([]);
    });

    expect(paddingTop()).toBeCloseTo(heightOf(headerBlock()), 0);
    expect(paddingBottom()).toBe(0);
  });

  it('has no padding while the active cell is in a stuck row (#789, D8)', async () => {
    await setUp();
    for (const target of [headerCell('Name'), cell(FIRST_TOP, 0), cell(BOTTOM, 0)]) {
      await clickInPlace(target);
      expect([paddingTop(), paddingBottom()]).toEqual([0, 0]);

      await clickInPlace(cell(FIRST_DATA, 0));
      expect(paddingTop()).toBeGreaterThan(0);
      expect(paddingBottom()).toBeGreaterThan(0);
    }
  });
});

describe('WjGrid pinned rows: stacking (#270, § 5)', () => {
  async function expectTopCellOnTop(): Promise<void> {
    await scrollTo(grid.scrollHeight / 2);
    const target = cell(FIRST_TOP, 0);
    const box = rect(target);

    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);

    expect(target.contains(hit)).toBe(true);
  }

  it('paints a top row over the data rows and their pinned cells, with fixed rows', async () => {
    await setUp((h) => pinColumn(h, 'name'));
    await expectTopCellOnTop();
  });

  it('paints the slot of a dragged column over the pinned rows', async () => {
    await setUp((h) => h.reorder.set(true));
    const name = headerCell('Name');
    const from = rect(name);
    // Not over the last column: there the dragged one would cover its whole place.
    const to = rect(headerCell('Age'));
    const x = to.right - to.width / 4;
    pointer(name, 'pointerdown', from.left + from.width / 2);
    pointer(name, 'pointermove', from.left + from.width / 2 + 2);
    pointer(name, 'pointermove', x);
    await settle();
    const slot = grid.querySelector<HTMLElement>('.slot')!;
    const slotX = (rect(slot).left + rect(slot).right) / 2;
    // The slot lets the pointer through; hit-testable here only to see what is painted on top.
    slot.style.pointerEvents = 'auto';

    for (const target of [cell(FIRST_TOP, 0), cell(BOTTOM, 0)]) {
      const hit = document.elementFromPoint(slotX, rect(target).top + rect(target).height / 2);
      expect(hit?.classList).toContain('slot');
    }
    pointer(name, 'pointerup', x);
  });

  it('paints a top row over the data rows and their pinned cells, with variable rows', async () => {
    await setUp((h) => {
      pinColumn(h, 'name');
      withWrappedCity(h);
    });
    await expectTopCellOnTop();
  });
});

describe('WjGrid pinned rows: styles (#270, D10)', () => {
  it('does not stripe pinned rows', async () => {
    await setUp((h) => {
      h.striped.set(true);
      h.bottom.set([total(-3, 'Total'), total(-4, 'Average')]);
    });
    await mouseAway();
    const background = (element: Element): string => getComputedStyle(element).backgroundColor;

    expect(background(row(FIRST_DATA + 1))).not.toBe(background(row(FIRST_DATA)));
    expect(background(row(BOTTOM + 1))).toBe(background(row(BOTTOM)));
    expect(background(row(FIRST_TOP + 1))).toBe(background(row(FIRST_TOP)));
  });

  it('tints a pinned row on hover and on keyboard focus', async () => {
    await setUp();
    const tint = (element: Element): string =>
      getComputedStyle(element).getPropertyValue('--wj-grid-row-tint-internal').trim();
    await mouseAway();
    const plain = tint(row(BOTTOM));

    await userEvent.hover(cell(BOTTOM, 0));
    expect(tint(row(BOTTOM))).not.toBe(plain);

    await focusCell(cell(FIRST_TOP, 0));
    await mouseAway();
    await press('{ArrowRight}');
    expect(tint(row(FIRST_TOP))).not.toBe(plain);
  });

  it('gives rowClass the index in the section and applies cellClass to pinned cells', async () => {
    const calls: [string, number][] = [];
    await setUp((h) => {
      h.rowClass.set((person, index) => {
        calls.push([person.name, index]);
        return `section-${index}`;
      });
      h.cellClass.set(() => 'marked');
    });

    expect(calls).toContainEqual(['Target', 0]);
    expect(calls).toContainEqual(['Budget', 1]);
    expect(calls).toContainEqual(['Total', 0]);
    expect(calls).toContainEqual(['P5', 5]);
    expect(row(BOTTOM).classList).toContain('section-0');
    expect(row(BOTTOM).classList).toContain('pinned-row');
    expect(cell(BOTTOM, 1).classList).toContain('marked');
    expect(cell(FIRST_TOP, 0).classList).toContain('marked');
  });
});

describe('WjGrid pinned rows: keyboard (#270, D4, D6, G3)', () => {
  it('moves down from the header through the top, data and bottom rows', async () => {
    await setUp((h) => h.rows.set(people(3)));
    await focusCell(cell(FIRST_DATA, 0));
    await press('{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(active().getAttribute('role')).toBe('columnheader');

    await press('{ArrowDown}');
    expect(focusedRow()).toBe(FIRST_TOP);

    await press('{ArrowDown}{ArrowDown}');
    expect(focusedRow()).toBe(FIRST_DATA);

    await press('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(focusedRow()).toBe(FIRST_DATA + 3);
    expect(active().closest('.pinned-rows.bottom')).not.toBeNull();
  });

  it('moves along a pinned row with Home and End', async () => {
    await setUp();
    await focusCell(cell(BOTTOM, 1));

    await press('{End}');
    expect(active()).toBe(cell(BOTTOM, 2));

    await press('{Home}');
    expect(active()).toBe(cell(BOTTOM, 0));
  });

  it('goes to the last cell of the last bottom row with Ctrl+End, and to the header with Ctrl+Home', async () => {
    await setUp();
    await focusCell(cell(FIRST_DATA + 2, 0));

    await press('{Control>}{End}{/Control}');
    expect(active()).toBe(cell(BOTTOM, 2));

    await press('{Control>}{Home}{/Control}');
    expect(active()).toBe(headerCell('Name'));
    expect(grid.scrollTop).toBe(0);
  });

  it('pages from a top row as from the header, and stays at the top with PageUp', async () => {
    await setUp();
    await focusCell(cell(FIRST_DATA, 0));
    await press('{ArrowUp}{ArrowUp}{ArrowUp}{PageDown}');
    const fromHeader = focusedRow();
    expect(fromHeader).toBeGreaterThan(FIRST_DATA);

    await press('{Control>}{Home}{/Control}{ArrowDown}{PageUp}');
    expect(focusedRow()).toBe(FIRST_TOP);

    await press('{PageDown}');
    expect(focusedRow()).toBe(fromHeader);
  });

  it('pages from a bottom row into the data with PageUp, and stays with PageDown', async () => {
    await setUp();
    await focusCell(cell(BOTTOM, 0));

    await press('{PageDown}');
    expect(focusedRow()).toBe(BOTTOM);

    await press('{PageUp}');
    expect(focusedRow()).toBeGreaterThanOrEqual(FIRST_DATA);
    expect(focusedRow()).toBeLessThan(LAST_DATA);
  });

  it('keeps PageDown among the data rows from the last data row', async () => {
    await setUp();
    await focusCell(cell(BOTTOM, 0));
    await press('{ArrowUp}');
    expect(focusedRow()).toBe(LAST_DATA);

    await press('{PageDown}');
    expect(focusedRow()).toBe(LAST_DATA);
  });
});

describe('WjGrid pinned rows: focus recovery (#270, D5, CUJ 3, G5)', () => {
  function editOf(ariaRowIndex: number): HTMLElement {
    return cell(ariaRowIndex, 1).querySelector<HTMLElement>('.edit')!;
  }

  it('keeps focus in a widget of the totals row when a new totals object comes', async () => {
    await setUp((h) => h.withActions.set(true));
    await focusCell(editOf(BOTTOM));
    expect(active()).toBe(editOf(BOTTOM));

    host.bottom.set([total(-3, 'New total')]);
    await settle();

    expect(active()).toBe(editOf(BOTTOM));
    expect(active().textContent).toContain('New total');
  });

  it('keeps focus on the totals row, in its column, and goes to the last data row when it goes', async () => {
    await setUp();
    await focusCell(cell(BOTTOM, 1));

    host.bottom.set([total(-3, 'New total')]);
    await settle();
    expect(active()).toBe(cell(BOTTOM, 1));

    host.bottom.set([]);
    await settle();
    expect(focusedRow()).toBe(LAST_DATA);
    expect(active().dataset['col']).toBe('1');
  });
});

describe('WjGrid pinned rows: heights (#270, § 6)', () => {
  it('measures totals given after loading', async () => {
    await setUp((h) => {
      h.loading.set(true);
      h.rows.set([]);
      h.bottom.set([]);
    });

    host.loading.set(false);
    host.rows.set(people(100));
    host.bottom.set([total(-3, 'Total')]);
    await settle();
    await focusCell(cell(FIRST_DATA, 0));

    expect(paddingBottom()).toBeGreaterThan(40);
    expect(paddingBottom()).toBeCloseTo(heightOf(bottomBlock()!), 0);
  });

  it('grows a pinned row with a wrapped cell, and the padding follows', async () => {
    await setUp(withWrappedCity);
    await focusCell(cell(FIRST_DATA, 0));
    const before = paddingTop();

    host.top.set([{ ...total(-1, 'Target'), city: 'A city name long enough to wrap twice' }]);
    await settle();

    expect(heightOf(row(FIRST_TOP))).toBeGreaterThan(40);
    expect(paddingTop()).toBeGreaterThan(before - 40);
    expect(paddingTop()).toBeCloseTo(heightOf(headerBlock()) + heightOf(topBlock()!), 0);
  });

  it('sets the bottom padding to 0 when the bottom rows go', async () => {
    await setUp();
    await focusCell(cell(FIRST_DATA, 0));
    expect(paddingBottom()).toBeGreaterThan(0);

    host.bottom.set([]);
    await settle();

    expect(paddingBottom()).toBe(0);
  });

  it('gives a pinned row its rowMinHeight, asking once per pinned row', async () => {
    const asked = new Map<string, number>();
    await setUp((h) =>
      h.rowMinHeight.set((person) => {
        asked.set(person.name, (asked.get(person.name) ?? 0) + 1);
        return person.id < 0 ? 4 : 2.5;
      }),
    );

    expect(heightOf(row(BOTTOM))).toBeCloseTo(64, 0);
    expect(asked.get('Total')).toBe(1);
    expect(asked.get('Target')).toBe(1);
  });
});

describe('WjGrid pinned rows: dev warnings (#270, § 4)', () => {
  it('warns of duplicate keys within one pinned list, not of a key shared with a data row', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => {
      h.top.set([total(-1, 'Target'), total(-1, 'Again')]);
      h.bottom.set([total(5, 'Shares the key of P5')]);
    });

    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages).toContain('wj-grid: duplicate row keys in pinnedTopRows; set a unique rowId.');
    expect(messages.some((message) => message.includes('pinnedBottomRows'))).toBe(false);
    expect(messages.some((message) => message.includes('in rows;'))).toBe(false);
  });
});

describe('WjGrid pinned rows: none (#270, G6)', () => {
  it('renders the header block and the data rows only', async () => {
    await setUp((h) => {
      h.top.set([]);
      h.bottom.set([]);
    });
    const table = grid.querySelector('[role=grid]')!;

    expect(Array.from(table.children, (child) => child.className)).toEqual(['stuck-top', 'sizer']);
    expect(
      Array.from(table.querySelector('.stuck-top')!.children, (child) => child.className),
    ).toEqual(['header-rows']);
    const first = row(2);
    expect(first.parentElement!.classList).toContain('sizer');
    expect(first.getAttribute('role')).toBe('row');
    expect(cell(2, 0).dataset['row']).toBe('1');
    expect(cell(2, 0).getAttribute('aria-colindex')).toBe('1');
    expect(fixture.debugElement.queryAll(By.directive(MeasuredRow)).length).toBeGreaterThan(0);
  });
});

/** The largest `scrollTop` of the host. */
function maxScrollTop(): number {
  return grid.scrollHeight - grid.clientHeight;
}

/** Scrolled to the middle of the data, so any reveal on the block axis would show. */
async function scrollToMiddle(): Promise<number> {
  await scrollTo(Math.round(maxScrollTop() / 2));
  return grid.scrollTop;
}

describe('WjGrid pinned rows: reveal (#270, D9, CUJ 2, G4)', () => {
  it('keeps the data where they are for arrow keys along stuck rows', async () => {
    await setUp();
    await focusCell(cell(FIRST_TOP, 0));
    const top = await scrollToMiddle();

    await press('{ArrowRight}{ArrowRight}{ArrowUp}{ArrowLeft}');
    expect(active()).toBe(headerCell('Age'));
    expect(grid.scrollTop).toBe(top);

    await clickInPlace(cell(BOTTOM, 0));
    await press('{ArrowRight}{End}{Home}');
    expect(active()).toBe(cell(BOTTOM, 0));
    expect(grid.scrollTop).toBe(top);
  });

  it('keeps the data where they are for Enter and Tab into the widgets of a total', async () => {
    await setUp((h) => h.withActions.set(true));
    await focusCell(cell(BOTTOM, 0));
    const top = await scrollToMiddle();

    await press('{ArrowRight}{Enter}');
    expect(active()).toBe(grid.querySelector('.pinned-rows.bottom .edit'));
    expect(grid.scrollTop).toBe(top);

    await press('{Tab}');
    expect(active().classList).toContain('edit');
    expect(grid.scrollTop).toBe(top);
  });

  it('keeps a data cell reached through its widget clear of the bottom block', async () => {
    await setUp((h) => h.withActions.set(true));
    await focusCell(cell(FIRST_DATA + 5, 1));
    // The row half behind the bottom block.
    await scrollTo(
      grid.scrollTop + rect(row(FIRST_DATA + 5)).bottom - rect(bottomBlock()!).top + 20,
    );

    await press('{Enter}');
    await settle();

    expect(active().classList).toContain('edit');
    expect(rect(row(FIRST_DATA + 5)).bottom).toBeLessThanOrEqual(rect(bottomBlock()!).top + 1);
  });

  it('leaves the data where they are on a click on a top, a bottom and a header cell', async () => {
    await setUp();
    const top = await scrollToMiddle();

    await clickInPlace(cell(FIRST_TOP, 1));
    await clickInPlace(cell(BOTTOM, 1));
    await clickInPlace(headerCell('City'));

    expect(grid.scrollTop).toBe(top);
  });

  it.each([
    ['a header', () => headerCell('Age')],
    ['a target', () => cell(FIRST_TOP, 1)],
    ['a total', () => cell(BOTTOM, 1)],
  ])('leaves the data where they are on Tab into the grid with %s active', async (_, target) => {
    await setUp();
    await focusCell(target());
    const top = await scrollToMiddle();
    const before = document.createElement('button');
    grid.before(before);
    before.focus();

    await userEvent.tab();
    await settle();

    expect(active()).toBe(target());
    expect(grid.scrollTop).toBe(top);
    before.remove();
  });

  it('shows a data cell that a script focuses from a header (#789, D8)', async () => {
    await setUp();
    await focusCell(headerCell('Name'));
    const covered = row(FIRST_DATA + 9);
    // The row half behind the bottom block.
    await scrollTo(grid.scrollTop + rect(covered).bottom - rect(bottomBlock()!).top - 20);
    expect(rect(covered).bottom).toBeGreaterThan(rect(bottomBlock()!).top + 1);

    cell(FIRST_DATA + 9, 1).focus();
    await settle();

    expect(rect(covered).bottom).toBeLessThanOrEqual(rect(bottomBlock()!).top + 1);
  });

  it('does not move the data under a press on a button in view, from a header (#789, D8)', async () => {
    await setUp((h) => {
      h.withActions.set(true);
      h.rowMinHeight.set(() => 5);
    });
    await focusCell(headerCell('Name'));
    const cut = row(FIRST_DATA + 3);
    const button = cut.querySelector<HTMLElement>('.edit')!;
    // The button is in view, and the end of its row is not.
    await scrollTo(grid.scrollTop + rect(button).bottom + 2 - rect(bottomBlock()!).top);
    expect(rect(cut).bottom).toBeGreaterThan(rect(bottomBlock()!).top + 1);
    const top = grid.scrollTop;

    await clickInPlace(button);

    expect(grid.scrollTop).toBe(top);
  });

  it('does not move the data under a press on a cell half covered, from a header (#789, D8)', async () => {
    await setUp();
    await focusCell(headerCell('Name'));
    const covered = row(FIRST_DATA + 9);
    await scrollTo(grid.scrollTop + rect(covered).bottom - rect(bottomBlock()!).top - 15);
    expect(rect(covered).bottom).toBeGreaterThan(rect(bottomBlock()!).top + 1);
    const top = grid.scrollTop;

    await clickInPlace(cell(FIRST_DATA + 9, 1));

    expect(grid.scrollTop).toBe(top);
  });

  it('does not move the data between the press and the release on a checkbox (#789, D8)', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.columns.update((columns) => [
        ...columns,
        { id: 'select', header: 'Select', rowSelector: true },
      ]);
    });
    await focusCell(headerCell('Name'));
    const covered = row(FIRST_DATA + 9);
    await scrollTo(grid.scrollTop + rect(covered).bottom - rect(bottomBlock()!).top - 15);
    expect(rect(covered).bottom).toBeGreaterThan(rect(bottomBlock()!).top + 1);
    const top = grid.scrollTop;
    const checkbox = covered.querySelector<HTMLElement>('[data-wj-grid-select] > input')!;

    checkbox.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await settle();

    expect(covered.contains(active())).toBe(true);
    expect(grid.scrollTop).toBe(top);
  });

  it('shows the end of the data on Ctrl+End, with and without bottom rows', async () => {
    await setUp();
    await focusCell(cell(FIRST_DATA + 2, 0));
    await press('{Control>}{End}{/Control}');
    expect(grid.scrollTop).toBeCloseTo(maxScrollTop(), 0);

    host.bottom.set([]);
    await settle();
    await press('{Control>}{Home}{/Control}{ArrowDown}{ArrowDown}{ArrowDown}');
    await press('{Control>}{End}{/Control}');
    expect(focusedRow()).toBe(LAST_DATA);
    expect(grid.scrollTop).toBeCloseTo(maxScrollTop(), 0);
  });

  it('ends at the end of the data with rows sized by their content, and Ctrl+Home at 0 (§ 7)', async () => {
    await setUp(withWrappedCity);
    await focusCell(cell(FIRST_DATA, 0));

    await press('{Control>}{End}{/Control}');
    await settle();
    expect(focusedRow()).toBe(BOTTOM);
    expect(grid.scrollTop).toBeCloseTo(maxScrollTop(), 0);
    expect(rect(row(LAST_DATA)).bottom).toBeLessThanOrEqual(rect(bottomBlock()!).top + 1);

    await press('{Control>}{Home}{/Control}');
    await settle();
    expect(grid.scrollTop).toBe(0);
  });
});

/** A block before the grid, so that only its first `shown` pixels are in the page's view. */
function pushBelowFold(shown: number): HTMLElement {
  const spacer = document.createElement('div');
  spacer.style.height = `${Math.max(0, window.innerHeight - shown)}px`;
  grid.before(spacer);
  return spacer;
}

describe('WjGrid pinned rows: reveal in a scrolling page (#270, D9, G4)', () => {
  afterEach(() => {
    document.querySelectorAll('[data-spacer]').forEach((spacer) => spacer.remove());
    window.scrollTo(0, 0);
  });

  it('shows the totals row in the page on Ctrl+End in a grid partly below the fold', async () => {
    await setUp();
    pushBelowFold(200).dataset['spacer'] = '';
    window.scrollTo(0, 0);
    await focusCell(cell(FIRST_DATA, 0));

    await press('{Control>}{End}{/Control}');
    await settle();

    expect(focusedRow()).toBe(BOTTOM);
    expect(rect(cell(BOTTOM, 0)).bottom).toBeLessThanOrEqual(window.innerHeight + 1);
    expect(rect(cell(BOTTOM, 0)).top).toBeGreaterThanOrEqual(0);
  });

  it('shows the totals row in the page on Tab into a grid that grows with its rows', async () => {
    await setUp((h) => {
      h.height.set(null);
      h.grow.set(true);
      h.rows.set(people(40));
    });
    await focusCell(cell(BOTTOM - 60, 1));
    await press('{Control>}{End}{/Control}');
    const before = document.createElement('button');
    before.dataset['spacer'] = '';
    grid.before(before);
    window.scrollTo(0, 0);
    before.focus({ preventScroll: true });
    await settle();

    await userEvent.tab();
    await settle();

    const totals = cell(BOTTOM - 60, 2);
    expect(active()).toBe(totals);
    expect(rect(totals).top).toBeGreaterThanOrEqual(-1);
    expect(rect(totals).bottom).toBeLessThanOrEqual(window.innerHeight + 1);
  });
});

describe('WjGrid pinned rows: column-group header (#270, D9, G4)', () => {
  it('keeps the data where they are along the column-group header row', async () => {
    await setUp((h) => {
      h.groups.set([{ id: 'person', header: 'Person' }]);
      h.columns.update((columns) =>
        columns.map((column) =>
          column.id === 'city' ? column : { ...column, columnGroup: 'person' },
        ),
      );
    });
    await focusCell(headerCell('Age'));
    const top = await scrollToMiddle();

    await press('{ArrowUp}');
    expect(active().textContent).toContain('Person');
    expect(grid.scrollTop).toBe(top);

    await press('{ArrowDown}');
    expect(active()).toBe(headerCell('Age'));
    expect(grid.scrollTop).toBe(top);
  });
});

/*
 * A short grid (D11, CUJ 4): columns without a menu, so the header block is one 2.5 rem row; one
 * top and one bottom row of 2.5 rem, each block with its 2 px line. At a 16 px root font both
 * blocks and one data row need 10 rem + 4 px. Logical rows: 0 (header), 1 (top), 2–101 (data),
 * 102 (bottom); `aria-rowindex` is one more.
 */
const SHORT_FIRST_DATA = 3;
const SHORT_LAST_DATA = 102;
const SHORT_BOTTOM = 103;
const FITS = 10.25;
const TOO_SHORT = 10.1875;

function shortGrid(height: number) {
  return (h: PinnedHost) => {
    h.columns.set([
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'age', header: 'Age', field: 'age', type: 'number' },
    ]);
    h.top.set([total(-1, 'Target')]);
    h.height.set(height);
  };
}

function topUnstuck(): boolean {
  return grid.classList.contains('top-unstuck');
}

function bottomUnstuck(): boolean {
  return grid.classList.contains('bottom-unstuck');
}

describe('WjGrid pinned rows: short grids (#270, D11, CUJ 4)', () => {
  it('sticks both blocks when they and one data row fit', async () => {
    await setUp(shortGrid(FITS));

    expect(heightOf(headerBlock())).toBeCloseTo(40, 0);
    expect(heightOf(topBlock()!)).toBeCloseTo(42, 0);
    expect(heightOf(bottomBlock()!)).toBeCloseTo(42, 0);
    expect(bottomUnstuck()).toBe(false);
    expect(getComputedStyle(bottomBlock()!).position).toBe('sticky');
  });

  it('lets the bottom rows follow the data in a host one pixel lower, steadily', async () => {
    await setUp(shortGrid(TOO_SHORT));

    expect(bottomUnstuck()).toBe(true);
    expect(paddingBottom()).toBe(0);
    expect(getComputedStyle(grid.querySelector('.stuck-top')!).position).toBe('sticky');
    expect(getComputedStyle(bottomBlock()!).position).not.toBe('sticky');

    host.height.set(FITS);
    await settle();
    expect(bottomUnstuck()).toBe(false);

    host.height.set(TOO_SHORT);
    await settle();
    host.height.set(TOO_SHORT);
    await settle();
    expect(bottomUnstuck()).toBe(true);
  });

  it('pages by the body in view less one base row', async () => {
    await setUp(shortGrid(TOO_SHORT));
    await focusCell(cell(SHORT_FIRST_DATA, 0));

    // 5.0625 rem in view below the top block, less one base row: 2.5625 rem, one row.
    await press('{PageDown}');
    expect(focusedRow()).toBe(SHORT_FIRST_DATA + 1);
  });

  it('puts the bottom row after the last data row, and Ctrl+End shows it', async () => {
    await setUp(shortGrid(TOO_SHORT));
    await focusCell(cell(SHORT_FIRST_DATA, 0));

    await press('{Control>}{End}{/Control}');

    expect(focusedRow()).toBe(SHORT_BOTTOM);
    expect(grid.scrollTop).toBeCloseTo(maxScrollTop(), 0);
    // Within the row's 1 px line, as elsewhere in this spec.
    expect(
      Math.abs(rect(bottomBlock()!).top - rect(row(SHORT_LAST_DATA)).bottom),
    ).toBeLessThanOrEqual(1);
    expect(rect(bottomBlock()!).bottom).toBeCloseTo(contentBottom(), 0);
  });

  it('paints the top block over the bottom rows scrolled under it (§ 5)', async () => {
    // Bottom rows taller than what the top block leaves: at the end, one is under the top row.
    await setUp((h) => {
      shortGrid(8)(h);
      h.bottom.set([total(-3, 'Total'), total(-4, 'Mean'), total(-5, 'Most')]);
    });
    expect(topUnstuck()).toBe(false);
    await scrollTo(maxScrollTop());
    const target = cell(SHORT_FIRST_DATA - 1, 0);
    const box = rect(target);
    expect(rect(bottomBlock()!).top).toBeLessThan(box.top + box.height / 2);

    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);

    expect(target.contains(hit)).toBe(true);
  });
});

/*
 * A low grid (#605): the header and the top row take 5.125 rem, so with less than a data row more
 * they scroll away with the data. Same rows as the short grid.
 */
const LOW = 6;
const LOW_FITS = 7.625;
const LOW_BLOCK = 82;

/** The first data row not all above the grid's edge or the stuck block, and where it starts. */
function firstRowInView(): { row: number; top: number } {
  const line = topUnstuck() ? rect(grid).top : rect(grid.querySelector('.stuck-top')!).bottom;
  const rows = Array.from(grid.querySelectorAll<HTMLElement>('.sizer > .row:not(.detached)'));
  const first = rows.find((element) => rect(element).bottom > line + 1)!;
  return { row: Number(first.getAttribute('aria-rowindex')), top: rect(first).top - line };
}

function expectInView(element: Element): void {
  expect(rect(element).top).toBeGreaterThanOrEqual(rect(grid).top - 1);
  expect(rect(element).bottom).toBeLessThanOrEqual(rect(grid).bottom + 1);
}

describe('WjGrid pinned rows: low grids (#605)', () => {
  it('keeps the top block stuck while it leaves room for one row', async () => {
    await setUp(shortGrid(LOW_FITS));
    expect(topUnstuck()).toBe(false);
    await scrollTo(400);
    expect(firstRowInView()).toEqual({ row: SHORT_FIRST_DATA + 10, top: 0 });
  });

  it('opens at the top, and shows every data row when scrolled', async () => {
    await setUp(shortGrid(LOW));
    expect(topUnstuck()).toBe(true);
    expect(getComputedStyle(grid).scrollPaddingTop).toBe('0px');
    expect(getComputedStyle(grid.querySelector('.stuck-top')!).position).toBe('relative');
    expect(grid.scrollTop).toBe(0);
    expectInView(headerCell('Name'));

    await scrollTo(LOW_BLOCK);
    expect(firstRowInView()).toEqual({ row: SHORT_FIRST_DATA, top: 0 });
    expectInView(row(SHORT_FIRST_DATA));

    await scrollTo(maxScrollTop() - rect(bottomBlock()!).height);
    expectInView(row(SHORT_LAST_DATA));
  });

  it('keeps the active cell in view for the keys, up into the header', async () => {
    await setUp(shortGrid(LOW));
    await focusCell(cell(SHORT_FIRST_DATA, 0));
    for (const key of ['{PageDown}', '{PageDown}', '{ArrowDown}', '{PageUp}']) {
      await press(key);
      expectInView(active());
    }
    await press('{Control>}{End}{/Control}');
    expect(focusedRow()).toBe(SHORT_BOTTOM);
    expectInView(active());

    await press('{Control>}{Home}{/Control}');
    expect(active()).toBe(headerCell('Name'));
    expectInView(active());

    await press('{ArrowDown}');
    await press('{ArrowDown}');
    await press('{ArrowDown}');
    expect(focusedRow()).toBe(SHORT_FIRST_DATA + 1);
    expectInView(active());
    for (let i = 0; i < 3; i++) {
      await press('{ArrowUp}');
      expectInView(active());
    }
    expect(active()).toBe(headerCell('Name'));
  });

  it('keeps the first row in view when the grid gets lower and taller again', async () => {
    await setUp(shortGrid(20));
    await scrollTo(50 * 40 + 10);
    const before = firstRowInView();

    host.height.set(LOW);
    await settle();
    expect(topUnstuck()).toBe(true);
    expect(firstRowInView()).toEqual(before);

    host.height.set(20);
    await settle();
    expect(topUnstuck()).toBe(false);
    expect(firstRowInView()).toEqual(before);
  });

  it('keeps the first row in view when a top row is added', async () => {
    await setUp(shortGrid(LOW));
    await scrollTo(50 * 40);
    const before = firstRowInView();
    host.top.update((rows) => [...rows, total(-2, 'Budget')]);
    await settle();
    await settle();
    expect(firstRowInView().row).toBe(before.row + 1);
    expect(firstRowInView().top).toBeCloseTo(before.top, 0);
  });

  it('shows the data rows of a grid that fits its blocks only at 100 % text', async () => {
    await setUp(shortGrid(LOW_FITS));
    grid.style.height = `${LOW_FITS * 16}px`;
    document.documentElement.style.fontSize = '200%';
    try {
      await settle();
      await settle();
      const unstuck = topUnstuck();
      await scrollTo(2 * LOW_BLOCK + 100);
      expect(unstuck).toBe(true);
      expect(rect(row(firstRowInView().row)).top).toBeLessThan(rect(grid).bottom);
    } finally {
      document.documentElement.style.removeProperty('font-size');
    }
  });
});
