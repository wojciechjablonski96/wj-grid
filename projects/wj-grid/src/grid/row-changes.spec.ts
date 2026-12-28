import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellRange,
  type WjGridColumn,
  type WjGridCombinedFilter,
  type WjGridFilters,
  WjGridPaginator,
  type WjGridSortKey,
  wjGridChangeRows,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, keydown, settle, useGrid } from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';

/* Rows that come, change and go while the user looks at others (#282, D4 and D5). */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly hours: number;
}

/** Some rows are taller than others where they may wrap. */
const shift = (id: number, name = `Row ${id}${' long'.repeat(id % 9)}`, hours = 0): Shift => ({
  id,
  name,
  hours,
});

const NAME: WjGridColumn<Shift> = {
  id: 'name',
  header: 'Name',
  field: 'name',
  width: 10,
  rowHeader: true,
  sortable: true,
};
const HOURS: WjGridColumn<Shift> = {
  id: 'hours',
  header: 'Hours',
  field: 'hours',
  type: 'number',
  width: 8,
  filterable: true,
};

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      [cardBelow]="cards() ? 60 : undefined"
      [cellSelection]="true"
      [columns]="columns()"
      [combinedFilter]="combinedFilter()"
      [filters]="filters()"
      [growWithRows]="grow()"
      [pinnedTopRows]="totals()"
      [rowId]="rowId"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="grow() ? null : height()"
      [style.width.rem]="30"
      (cellRangeChange)="ranges.push($event)"
    />
    @if (paged()) {
      <wj-grid-paginator [for]="grid" [pageSize]="50" [(pageIndex)]="pageIndex" />
    }
  `,
})
class ShiftsHost {
  readonly cards = signal(false);
  readonly grow = signal(false);
  readonly height = signal(20);
  readonly wrap = signal(false);
  readonly hasHours = signal(true);
  readonly paged = signal(false);
  readonly pageIndex = signal(1);

  readonly totals = signal<readonly Shift[]>([]);
  readonly combinedFilter = signal<WjGridCombinedFilter | null>(null);
  readonly filters = signal<WjGridFilters>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly rows = signal<readonly Shift[]>(Array.from({ length: 200 }, (_, id) => shift(id)));
  readonly rowId = (row: Shift): number => row.id;
  readonly ranges: (WjGridCellRange<Shift> | null)[] = [];
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    { ...NAME, wrap: this.wrap() },
    ...(this.hasHours() ? [HOURS] : []),
  ]);
}

let fixture: ComponentFixture<ShiftsHost>;
let host: ShiftsHost;

async function setUp(configure: (h: ShiftsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ShiftsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function change(changes: {
  put?: Shift[];
  remove?: number[];
  at?: 'start' | 'end' | number;
}): Promise<void> {
  host.rows.update((rows) => wjGridChangeRows(rows, { rowId: host.rowId, ...changes }));
  await settle();
}

const gridHost = (): HTMLElement => gridElement().closest('wj-grid')!;

async function scrollTo(top: number): Promise<void> {
  gridHost().scrollTop = top;
  gridHost().dispatchEvent(new Event('scroll'));
  await settle();
}

/** The drawn element of a data row or a card, by the text of its first cell. */
function drawn(name: string): HTMLElement | undefined {
  return [...gridElement().querySelectorAll<HTMLElement>('.sizer > .row')].find((row) =>
    row.textContent?.includes(name),
  );
}

const topOf = (name: string): number => Math.round(drawn(name)!.getBoundingClientRect().top);

/** The name of the row at a third of the grid, well in view. */
function nameInView(): string {
  const box = gridHost().getBoundingClientRect();
  const rows = [...gridElement().querySelectorAll<HTMLElement>('.sizer > .row')];
  const row = rows.find((one) => one.getBoundingClientRect().bottom > box.top + box.height / 3)!;
  return /Row \d+/.exec(row.textContent ?? '')![0];
}

/** Does the change and says how far the row in view moved. */
async function movedBy(action: () => Promise<void>): Promise<number> {
  const name = nameInView();
  const before = topOf(name);
  await action();
  return topOf(name) - before;
}

const added = (count: number): Shift[] =>
  Array.from({ length: count }, (_, index) => shift(1000 + index, `New ${index}`));

describe('rows that change around the ones in view (#282, D4)', () => {
  it.each<[string, (h: ShiftsHost) => void]>([
    ['rows of one height', () => undefined],
    ['rows as tall as their content', (h) => h.wrap.set(true)],
    ['cards', (h) => h.cards.set(true)],
    ['pinned rows', (h) => h.totals.set([shift(-1, 'Total')])],
  ])('stay in place with %s', async (_, configure) => {
    await setUp(configure);
    await scrollTo(1500);
    expect(await movedBy(() => change({ put: added(3), at: 'start' }))).toBe(0);
    expect(await movedBy(() => change({ remove: [1000, 1001, 0, 1] }))).toBe(0);
    expect(await movedBy(() => change({ put: added(5) }))).toBe(0);
  });

  it('stay in place when every row is another object', async () => {
    await setUp();
    await scrollTo(1500);
    const moved = await movedBy(async () => {
      host.rows.update((rows) => [...added(2), ...rows.map((row) => ({ ...row }))]);
      await settle();
    });
    expect(moved).toBe(0);
  });

  it('stay in place when the first of them goes', async () => {
    await setUp();
    await scrollTo(1500);
    const first = Number(
      drawn(nameInView())!.previousElementSibling!.textContent!.match(/Row (\d+)/)![1],
    );
    // The rows below it close the gap; none moves by more than that.
    const moved = await movedBy(() => change({ remove: [first] }));
    expect(Math.abs(moved)).toBeLessThanOrEqual(drawn(nameInView())!.offsetHeight);
  });

  it('do not follow an active row that an edit sorts elsewhere', async () => {
    await setUp((h) => {
      h.sort.set([{ columnId: 'name', direction: 'asc' }]);
      h.rows.set(Array.from({ length: 200 }, (_, id) => shift(id, `Row ${1000 + id}`)));
    });
    await scrollTo(1500);
    const id = Number(nameInView().slice(4)) - 1000;
    cell(id + 2, 0).focus();
    await settle();
    const before = gridHost().scrollTop;
    await change({ put: [shift(id, 'Zoë')] });
    expect(Math.abs(gridHost().scrollTop - before)).toBeLessThan(80);
  });

  it.each([false, true])('show a row added at the start of a grid there, cards %s', async (on) => {
    await setUp((h) => h.cards.set(on));
    await change({ put: [shift(1000, 'New, with a much longer name than all the others')], at: 0 });
    expect(gridHost().scrollTop).toBe(0);
    await change({ put: [shift(1001)], at: 0 });
    expect(gridHost().scrollTop).toBe(0);
  });

  it('stay in place at the start while focus is on one of them', async () => {
    await setUp();
    cell(3, 0).focus();
    await settle();
    expect(await movedBy(() => change({ put: added(2), at: 0 }))).toBe(0);
    expect(document.activeElement?.textContent).toContain('Row 1');
  });

  it('do not hold the view when a sort or a filter comes with the new rows', async () => {
    await setUp();
    await scrollTo(1500);
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await change({ put: added(3), at: 0 });
    expect(gridHost().scrollTop).toBe(1500);
    host.filters.set({ hours: { conditions: [{ operator: 'equals', value: 0 }] } });
    await change({ remove: [1000] });
    expect(gridHost().scrollTop).toBe(1500);
  });

  it('do not hold the view when a filter across columns comes with the new rows', async () => {
    await setUp();
    await scrollTo(1500);
    const noHours = { columnId: 'hours', operator: 'atLeast', value: 0 } as const;
    host.combinedFilter.set({ join: 'and', items: [noHours] });
    await change({ put: added(3), at: 0 });
    expect(gridHost().scrollTop).toBe(1500);
  });

  it('stay in place on a page after the rows that come, until another page is shown', async () => {
    await setUp((h) => h.paged.set(true));
    await scrollTo(800);
    expect(await movedBy(() => change({ put: added(2), at: 0 }))).toBe(0);
    host.pageIndex.set(2);
    await change({ put: [shift(2000)], at: 0 });
    expect(nameInView()).not.toBe('');
  });

  it('stay in place through two changes before one render', async () => {
    await setUp();
    await scrollTo(1500);
    const moved = await movedBy(async () => {
      host.rows.update((rows) => [shift(3000), ...rows]);
      await change({ put: added(2), at: 0 });
    });
    expect(moved).toBe(0);
  });

  it('stay in place below a header that scrolls away', async () => {
    await setUp((h) => {
      h.height.set(9);
      h.totals.set([shift(-1, 'Total'), shift(-2, 'Total'), shift(-3, 'Total')]);
    });
    expect(gridHost().classList).toContain('top-unstuck');
    await scrollTo(1500);
    expect(await movedBy(() => change({ put: added(3), at: 0 }))).toBe(0);
  });

  it('are not scrolled when none of those in view is left', async () => {
    await setUp();
    await scrollTo(1500);
    host.rows.set(Array.from({ length: 200 }, (_, index) => shift(5000 + index)));
    await settle();
    expect(gridHost().scrollTop).toBe(1500);
  });

  it('may change while the grid is hidden', async () => {
    await setUp();
    gridHost().style.display = 'none';
    await change({ put: added(3), at: 0 });
    gridHost().style.display = '';
    await settle();
    expect(gridHost().scrollTop).toBe(0);
  });

  it('leave the page alone when the grid grows with its rows', async () => {
    await setUp((h) => h.grow.set(true));
    await change({ put: added(3), at: 0 });
    expect(gridHost().scrollTop).toBe(0);
  });

  it('may all be gone', async () => {
    await setUp();
    await scrollTo(1500);
    host.rows.set([]);
    await settle();
    expect(gridHost().scrollTop).toBe(0);
  });
});

describe('marked cells while rows change (#282, D5)', () => {
  /** The ids of the marked rows, as the DOM has them. */
  const marked = (): string[] => [
    ...new Set(
      [...gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-range]')].map(
        (one) => /(Row|New) \d+/.exec(one.closest('.row')!.textContent ?? '')![0],
      ),
    ),
  ];

  async function markTwoRows(): Promise<void> {
    cell(4, 0).focus();
    await settle();
    keydown({ key: 'ArrowDown', shiftKey: true });
    await settle();
    expect(marked()).toEqual(['Row 2', 'Row 3']);
  }

  it('stay marked when rows come or go above and below, with no event', async () => {
    await setUp();
    await markTwoRows();
    const count = host.ranges.length;
    await change({ put: added(2), at: 0 });
    await change({ remove: [0, 9] });
    expect(marked()).toEqual(['Row 2', 'Row 3']);
    expect(host.ranges).toHaveLength(count);
    keydown({ key: 'ArrowDown', shiftKey: true });
    await settle();
    expect(marked()).toEqual(['Row 2', 'Row 3', 'Row 4']);
  });

  it('send their new rows when one of them changes', async () => {
    await setUp();
    await markTwoRows();
    await change({ put: [shift(3, 'Row 3', 9)] });
    expect(host.ranges.at(-1)?.rows[1].hours).toBe(9);
  });

  it('end when a row comes between them, or one goes', async () => {
    await setUp();
    await markTwoRows();
    await change({ put: added(1), at: 3 });
    expect(marked()).toEqual([]);
    expect(host.ranges.at(-1)).toBeNull();
    await change({ remove: [1000] });
    expect(marked()).toEqual([]);
    await markTwoRows();
    await change({ remove: [3] });
    expect(marked()).toEqual([]);
  });

  it('end when the columns change after their rows moved', async () => {
    await setUp();
    await markTwoRows();
    await change({ put: added(1), at: 0 });
    expect(marked()).toEqual(['Row 2', 'Row 3']);
    host.hasHours.set(false);
    await settle();
    expect(marked()).toEqual([]);
  });

  it('end under a drag when a row comes between its corners', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(4, 0)));
    await change({ put: added(1), at: 2 });
    await moveTo(middle(cell(5, 0)));
    expect(marked()).toEqual([]);
    await release();
    expect(host.ranges).toEqual([]);
  });

  it('do not start from a press before the rows changed', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await change({ put: added(1), at: 0 });
    await moveTo(middle(cell(5, 0)));
    expect(marked()).toEqual([]);
    await release();
  });

  it('leave the scroll to a drag', async () => {
    await setUp();
    await scrollTo(1500);
    const pressed = drawn(nameInView())!;
    mouseDown(pressed.querySelector<HTMLElement>('[data-wj-grid-cell]')!);
    await moveTo(middle(pressed.nextElementSibling!));
    await change({ put: added(3), at: 0 });
    expect(gridHost().scrollTop).toBe(1500);
    await release();
  });

  it('go on under a drag, from the row it started on, and Escape goes back to it', async () => {
    await setUp();
    mouseDown(cell(3, 0));
    await moveTo(middle(cell(4, 0)));
    expect(marked()).toEqual(['Row 1', 'Row 2']);
    await change({ put: added(1), at: 0 });
    await moveTo(middle(drawn('Row 3')!.querySelector<HTMLElement>('[data-wj-grid-cell]')!));
    expect(marked()).toEqual(['Row 1', 'Row 2', 'Row 3']);
    keydown({ key: 'Escape' });
    await settle();
    expect(marked()).toEqual([]);
    expect(document.activeElement?.textContent).toContain('Row 1');
    await release();
  });
});
