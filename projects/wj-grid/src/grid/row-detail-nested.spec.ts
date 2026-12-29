import { Component, computed, signal, type TemplateRef, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridRowDetail,
} from '@wojciechjablonski/grid-angular';
import { active, focusInPlace, gridElement, press, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* A grid in the detail of a row of another (#287, D8). */

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Outer"
      striped
      [columns]="columns"
      [growWithRows]="grows()"
      [rowId]="rowId"
      [rowMinHeight]="tall()"
      [rows]="rows()"
      [style.height.rem]="grows() ? null : height()"
      [style.width.rem]="50"
      [(openRowDetails)]="open"
    >
      <ng-template let-person [wjGridRowDetail]="rows()">
        @if (withButton()) {
          <button type="button" class="before">Before</button>
        }
        <wj-grid
          cellSelection
          [ariaLabel]="'Under ' + person.name"
          [cardBelow]="innerCardBelow()"
          [cellMenu]="true"
          [columns]="innerColumns()"
          [loading]="loading()"
          [rowId]="rowId"
          [rowSelection]="selects() ? 'multiple' : undefined"
          [rows]="innerRows()"
          [style.height.rem]="12"
        >
          <ng-template let-inner [wjGridRowDetail]="rows()">
            <input class="deep" [attr.aria-label]="inner.name" />
          </ng-template>
        </wj-grid>
      </ng-template>
    </wj-grid>
    <ng-template #gridInCell>
      <wj-grid ariaLabel="In a cell" class="in-cell" [columns]="columns" [rows]="innerRows()" />
    </ng-template>
    <button type="button" class="after">After</button>
  `,
})
class NestedHost {
  readonly gridInCell = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('gridInCell');
  readonly rows = signal<readonly Person[]>(people(5));
  readonly innerRows = signal<readonly Person[]>(people(4));
  readonly rowId = (row: Person): number => row.id;
  readonly open = signal<Readonly<Record<string, boolean>>>({ 0: true });
  readonly withButton = signal(false);
  readonly loading = signal(false);
  readonly innerCardBelow = signal<number | undefined>(undefined);
  readonly selects = signal(false);
  readonly grows = signal(false);
  readonly height = signal(40);
  readonly hasGridInCell = signal(false);
  readonly editable = signal(false);
  readonly wraps = signal(false);
  readonly tall = signal<((row: Person) => number) | undefined>(undefined);
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'city', header: 'City', field: 'city' },
  ];
  readonly innerColumns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', wrap: this.wraps() },
    { id: 'age', header: 'Age', field: 'age', type: 'number', editable: this.editable() },
    ...(this.selects() ? [{ id: 'pick', header: 'Pick', rowSelector: true }] : []),
    ...(this.hasGridInCell() ? [{ id: 'grid', header: 'Grid', cell: this.gridInCell() }] : []),
  ]);
}

let host: NestedHost;
let fixture: ComponentFixture<NestedHost>;

async function setUp(configure: (h: NestedHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(NestedHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await settle();
}

const inner = (index = 0): HTMLElement =>
  gridElement().querySelectorAll<HTMLElement>('wj-grid')[index];
const own = (grid: HTMLElement, selector: string): HTMLElement[] =>
  Array.from(grid.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.closest('wj-grid') === grid,
  );
const cellOf = (grid: HTMLElement, row: number, column: number): HTMLElement =>
  own(grid, `[data-wj-grid-cell][data-row="${row}"][data-col="${column}"]`)[0];
const detailOf = (grid: HTMLElement, row: number): HTMLElement =>
  own(grid, `[data-wj-grid-detail][data-row="${row}"]`)[0];
const tabStops = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('[tabindex="0"]'));

/** Into the first detail of the outer grid, by the keys. */
async function enter(): Promise<void> {
  cellOf(gridElement(), 1, 0).focus();
  await press('{ArrowDown}');
  expect(active()).toBe(detailOf(gridElement(), 1));
  await press('{Enter}');
  await settle();
}

describe('a grid in a detail: the Tab order (#287, D8)', () => {
  it('is no tab stop until the detail is entered', async () => {
    await setUp();
    expect(tabStops()).toHaveLength(1);
    expect(tabStops()[0].closest('wj-grid')).toBe(gridElement());
    detailOf(gridElement(), 1).focus();
    await press('{Tab}');
    expect(active().className).toBe('after');
  });

  it('is entered by Enter, moved in by its own keys and left by Escape', async () => {
    await setUp();
    await enter();
    expect(active().closest('wj-grid')).toBe(inner());
    const start = active();
    await press('{ArrowDown}{ArrowRight}');
    expect(active()).not.toBe(start);
    expect(active().dataset['col']).toBe('1');
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
    expect(tabStops()).toEqual([detailOf(gridElement(), 1)]);
    await press('{Enter}');
    await settle();
    // Where the user was in it.
    expect(active().dataset['col']).toBe('1');
  });

  it('is entered and left as cards too', async () => {
    await setUp((h) => h.innerCardBelow.set(200));
    expect(own(inner(), '.card').length).toBeGreaterThan(1);
    expect(tabStops()).toHaveLength(1);
    await enter();
    const first = active();
    expect(first.closest('wj-grid')).toBe(inner());
    await press('{ArrowDown}');
    expect(active()).not.toBe(first);
    expect(active().closest('wj-grid')).toBe(inner());
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
  });

  it('comes in its place among the controls, and Tab leaves it and the outer grid', async () => {
    await setUp((h) => h.withButton.set(true));
    await enter();
    expect(active().className).toBe('before');
    await press('{Tab}');
    expect(active().closest('wj-grid')).toBe(inner());
    await press('{Shift>}{Tab}{/Shift}');
    expect(active().className).toBe('before');
    await press('{Tab}{Tab}');
    expect(active().className).toBe('after');
    await settle();
    expect(tabStops()).toHaveLength(1);
  });

  it('is passed over while its rows load', async () => {
    await setUp((h) => {
      h.innerRows.set([]);
      h.loading.set(true);
    });
    detailOf(gridElement(), 1).focus();
    await press('{Enter}');
    expect(active()).toBe(detailOf(gridElement(), 1));
    host.withButton.set(true);
    await settle();
    await press('{Enter}');
    expect(active().className).toBe('before');
  });

  it('is entered by a press on one of its cells', async () => {
    await setUp();
    cellOf(inner(), 2, 1).focus();
    await settle();
    expect(active()).toBe(cellOf(inner(), 2, 1));
    await press('{ArrowDown}');
    expect(active()).toBe(cellOf(inner(), 3, 1));
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
  });

  it('parks its own controls, not its cells, and the outer grid neither', async () => {
    await setUp();
    expect(own(inner(), '[data-wj-grid-cell][data-wj-grid-tabindex]')).toEqual([]);
    expect(inner().getAttribute('data-wj-grid-tabindex')).toBe('-1');
  });

  it('keeps what is in its own details out of the Tab order', async () => {
    await setUp();
    await enter();
    cellOf(inner(), 1, 0).focus();
    await press('{Enter}');
    const field = inner().querySelector<HTMLElement>('.deep')!;
    expect(field.tabIndex).toBe(-1);
    await press('{ArrowDown}{Enter}');
    expect(active()).toBe(field);
    await press('{Escape}');
    expect(active()).toBe(detailOf(inner(), 1));
    expect(field.tabIndex).toBe(-1);
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
  });
});

describe('a grid in a detail: its own keys (#287, D8)', () => {
  it('ends its range first, then Escape leaves it', async () => {
    await setUp();
    await enter();
    cellOf(inner(), 1, 0).focus();
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(own(inner(), '[data-wj-grid-range]')).toHaveLength(2);
    await press('{Escape}');
    expect(own(inner(), '[data-wj-grid-range]')).toHaveLength(0);
    expect(active().closest('wj-grid')).toBe(inner());
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
  });

  it('closes its menu, then its editor, and stays in', async () => {
    await setUp((h) => h.editable.set(true));
    await enter();
    focusInPlace(cellOf(inner(), 1, 1));
    await press('{Shift>}{F10}{/Shift}');
    expect(document.querySelector('wj-grid-menu[open], wj-grid-menu dialog[open], .item')).not.toBe(
      null,
    );
    await press('{Escape}');
    expect(active()).toBe(cellOf(inner(), 1, 1));
    await press('{F2}');
    expect(active().localName).toBe('input');
    await press('{Escape}');
    expect(active()).toBe(cellOf(inner(), 1, 1));
  });

  it('finds the focus again when its focused row goes', async () => {
    await setUp();
    await enter();
    cellOf(inner(), 4, 0).focus();
    await settle();
    host.innerRows.set(people(2));
    await settle();
    expect(active().closest('wj-grid')).toBe(inner());
    // The outer grid renders again too.
    cellOf(inner(), 2, 0).focus();
    await settle();
    host.innerRows.set(people(1));
    host.open.set({ 0: true, 3: true });
    await settle();
    expect(active().closest('wj-grid')).toBe(inner());
  });

  it('keeps the focus on a cell of it when a sort moves the outer rows', async () => {
    await setUp();
    await enter();
    const focused = cellOf(inner(), 2, 1);
    focused.focus();
    await settle();
    host.rows.update((rows) => [...rows].reverse());
    await settle();
    expect(active()).toBe(focused);
    await press('{ArrowDown}');
    expect(active()).toBe(cellOf(inner(), 3, 1));
  });

  it('keeps the focus on a control beside it when a sort moves the outer rows', async () => {
    await setUp((h) => h.withButton.set(true));
    await enter();
    const field = gridElement().querySelector<HTMLElement>('.before')!;
    field.focus();
    await settle();
    host.rows.update((rows) => [...rows].reverse());
    await settle();
    expect(active()).toBe(field);
  });

  it('takes the focus of a checkbox to its own cell, not to the detail', async () => {
    await setUp((h) => h.selects.set(true));
    await enter();
    const box = own(inner(), '[data-wj-grid-cell][data-row="2"] input')[0];
    box.focus();
    await settle();
    expect(active()).toBe(cellOf(inner(), 2, 2));
  });

  it('gives a date field to the inner grid, and Escape goes out one grid at a time (#789, D6)', async () => {
    await setUp();
    const date = document.createElement('input');
    date.type = 'date';
    cellOf(inner(), 2, 1).append(date);
    await settle();
    date.focus();
    await settle();
    expect(active()).toBe(date);
    await press('{Escape}');
    expect(active()).toBe(cellOf(inner(), 2, 1));
    await press('{Escape}');
    expect(active()).toBe(detailOf(gridElement(), 1));
  });

  it('gives the focus to the row when the detail closes', async () => {
    await setUp();
    await enter();
    host.open.set({});
    await settle();
    expect(active()).toBe(cellOf(gridElement(), 1, 0));
  });
});

describe('a grid in a detail: its look (#287, D8)', () => {
  const heights = (grid: HTMLElement): number[] =>
    own(grid, '.sizer > .row').map((row) => row.offsetHeight);
  const paddingOf = (grid: HTMLElement): string =>
    getComputedStyle(cellOf(grid, 1, 0)).paddingBlockStart;

  it('has rows of one height under rows of given heights', async () => {
    await setUp((h) => {
      h.tall.set(() => 5);
      h.open.set({});
    });
    host.open.set({ 0: true });
    await settle();
    await settle();
    expect(new Set(heights(inner()))).toEqual(new Set([40]));
    expect(paddingOf(inner())).toBe('0px');
    const tops = own(inner(), '.sizer > .row').map((row) => row.getBoundingClientRect().top);
    expect(tops[1] - tops[0]).toBeCloseTo(40, 0);
    expect(getComputedStyle(own(inner(), '.sizer > .row')[0]).position).toBe('absolute');
  });

  it('has no stripes of the outer grid', async () => {
    await setUp();
    // Not the row under the mouse, wherever another spec left it.
    const rows = own(inner(), '.sizer > .row:not(:hover)');
    const colours = rows.map((row) => getComputedStyle(row).backgroundColor);
    expect(rows.length).toBeGreaterThan(2);
    expect(new Set(colours).size).toBe(1);
  });

  it('takes the height of its own content', async () => {
    await setUp((h) => {
      h.wraps.set(true);
      h.innerRows.set([{ id: 0, name: 'long words '.repeat(60), age: 1, city: '' }, people(2)[1]]);
    });
    const [tall, low] = heights(inner());
    expect(tall).toBeGreaterThan(low);
  });

  it('stays stuck under an outer grid that does not stick', async () => {
    await setUp((h) => h.grows.set(true));
    const position = (grid: HTMLElement): string =>
      getComputedStyle(own(grid, '.stuck-top')[0]).position;
    expect(position(gridElement())).not.toBe('sticky');
    expect(position(inner())).toBe('sticky');
  });

  it('sticks its header while the outer one is let go', async () => {
    await setUp((h) => h.height.set(4));
    expect(gridElement().classList).toContain('top-unstuck');
    expect(inner().classList).not.toContain('top-unstuck');
    expect(getComputedStyle(own(inner(), '.stuck-top')[0]).position).toBe('sticky');
  });
});

describe('a grid in a cell of a grid in a detail (#287, D8)', () => {
  it('stays as a grid in a cell is today', async () => {
    await setUp((h) => h.hasGridInCell.set(true));
    const inCell = inner().querySelector<HTMLElement>('.in-cell')!;
    const cellAround = inCell.parentElement!.closest<HTMLElement>('[data-wj-grid-cell]')!;
    expect(cellAround.closest('wj-grid')).toBe(inner());
    // It has a stop, which the grid of that cell parks.
    expect(inCell.querySelectorAll('[data-wj-grid-tabindex="0"]').length).toBe(1);
    expect(tabStops()).toHaveLength(1);
  });
});
