import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid';
import type { MockInstance } from 'vitest';
import { userEvent } from 'vitest/browser';

/*
 * The column order and the user's visibility, driven from outside (#262, PR 1;
 * docs/designs/wj-grid-262-column-reorder.md, D1-D4, D14), in a real browser.
 */

interface Person {
  id: number;
  name: string;
  age: number;
  city: string;
}

function people(count: number): Person[] {
  return Array.from({ length: count }, (_, i) => ({ id: i, name: `P${i}`, age: i, city: `C${i}` }));
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width]="width()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [sort]="sort()"
      [order]="order()"
      [visibility]="visibility()"
      (orderChange)="writes.push('order')"
      (visibilityChange)="writes.push('visibility')"
    />
  `,
})
class ColumnsHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ]);
  readonly rows = signal<readonly Person[]>(people(50));
  readonly rowId = (row: Person): number => row.id;
  readonly width = signal('50rem');
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly writes: string[] = [];
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<ColumnsHost>;
let host: ColumnsHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: ColumnsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ColumnsHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = fixture.nativeElement.querySelector('wj-grid');
}

function headers(): string[] {
  return Array.from(grid.querySelectorAll('[role=columnheader]'), (h) => h.textContent!.trim());
}

function table(): HTMLElement {
  return grid.querySelector('[role=grid]') as HTMLElement;
}

function active(): HTMLElement {
  return document.activeElement as HTMLElement;
}

function cell(ariaRowIndex: number, col: number): HTMLElement {
  return grid.querySelector(
    `[aria-rowindex="${ariaRowIndex}"] [data-wj-grid-cell][data-col="${col}"]`,
  ) as HTMLElement;
}

/** The first data row's cells, as [aria-colindex, text], in DOM order. */
function firstRow(): string[][] {
  const row = grid.querySelector('[aria-rowindex="2"]')!;
  return Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (c) => [
    c.getAttribute('aria-colindex')!,
    c.textContent!.trim(),
  ]);
}

describe('WjGrid order and visibility (#262)', () => {
  describe('D1, D3: order', () => {
    it('shows the declared order when order is empty', async () => {
      await setUp();

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('reorders headers and cells, DOM order and aria-colindex', async () => {
      await setUp((h) => h.order.set(['city', 'name', 'id', 'age']));

      expect(headers()).toEqual(['City', 'Name', 'Id', 'Age']);
      expect(firstRow()).toEqual([
        ['1', 'C0'],
        ['2', 'P0'],
        ['3', '0'],
        ['4', '0'],
      ]);
    });

    it('applies a change of columns at once while order is empty', async () => {
      await setUp();

      host.columns.update((columns) => [...columns].reverse());
      await settle();

      expect(headers()).toEqual(['City', 'Id', 'Age', 'Name']);
    });

    it('CUJ 7: places a new declared column by its declared neighbours', async () => {
      await setUp((h) => h.order.set(['city', 'age', 'name']));
      // Id, missing, goes after Age, its declared predecessor.
      expect(headers()).toEqual(['City', 'Age', 'Id', 'Name']);

      host.columns.update((columns) => [
        ...columns.slice(0, 2),
        { id: 'extra', header: 'Extra', field: 'name' },
        ...columns.slice(2),
      ]);
      await settle();

      // Extra goes after Age, its declared predecessor; Id after Extra.
      expect(headers()).toEqual(['City', 'Age', 'Extra', 'Id', 'Name']);
    });

    it('never writes order or visibility on load or on a definition change', async () => {
      await setUp((h) => {
        h.order.set(['city', 'age']);
        h.visibility.set({ city: false });
      });

      host.columns.update((columns) => columns.slice(1));
      await settle();

      expect(host.writes).toEqual([]);
    });
  });

  describe('D2, D4, D14: visibility', () => {
    it('hides a hideable column declared visible: false', async () => {
      await setUp((h) =>
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'city' ? { ...c, visible: false } : c)),
        ),
      );

      expect(headers()).toEqual(['Name', 'Age', 'Id']);
      expect(table().getAttribute('aria-colcount')).toBe('3');
    });

    it('shows a column declared hidden when the user chose to show it', async () => {
      await setUp((h) => {
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'city' ? { ...c, visible: false } : c)),
        );
        h.visibility.set({ city: true });
      });

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('hides a column the user hid, and counts only the shown columns', async () => {
      await setUp((h) => h.visibility.set({ id: false }));

      expect(headers()).toEqual(['Name', 'Age', 'City']);
      expect(table().getAttribute('aria-colcount')).toBe('3');
    });

    it('ignores and keeps entries of columns that cannot be hidden, and of unknown ids', async () => {
      const visibility = { name: false, age: false, ghost: false };
      await setUp((h) => h.visibility.set(visibility));

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(host.visibility()).toBe(visibility);
    });

    it('never hides the always-shown column, even when hideable', async () => {
      await setUp((h) => {
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'name' ? { ...c, hideable: true } : c)),
        );
        h.visibility.set({ name: false });
      });

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('D14: hideBelow wins over a choice to show', async () => {
      await setUp((h) => {
        h.width.set('30rem');
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'city' ? { ...c, hideBelow: 40 } : c)),
        );
        h.visibility.set({ city: true });
      });

      expect(headers()).toEqual(['Name', 'Age', 'Id']);
    });
  });

  describe('focus', () => {
    it('keeps the active cell on its column when the order changes', async () => {
      await setUp();
      await userEvent.click(cell(3, 3));
      await settle();
      expect(active().textContent!.trim()).toBe('C1');

      host.order.set(['city', 'name', 'age', 'id']);
      await settle();

      expect(active()).toBe(cell(3, 0));
      expect(active().textContent!.trim()).toBe('C1');
    });

    it('clamps to the same index when the focused column is hidden', async () => {
      await setUp();
      await userEvent.click(cell(3, 2));
      await settle();

      host.visibility.set({ id: false });
      await settle();

      // Id (index 2) is gone: City, now at index 2, takes the focus.
      expect(active()).toBe(cell(3, 2));
      expect(active().textContent!.trim()).toBe('C1');
      expect(grid.contains(active())).toBe(true);
    });
  });

  describe('sorting', () => {
    it('does not compare the rows again when the order or the visibility changes', async () => {
      const compare = vi.fn((a: unknown, b: unknown) => (a as number) - (b as number));
      await setUp((h) => {
        h.columns.update((columns) => columns.map((c) => (c.id === 'age' ? { ...c, compare } : c)));
        h.sort.set([{ columnId: 'age', direction: 'desc' }]);
      });
      expect(compare).toHaveBeenCalled();
      compare.mockClear();

      host.order.set(['age', 'name']);
      host.visibility.set({ city: false });
      await settle();

      expect(headers()).toEqual(['Age', 'Id', 'Name']);
      expect(compare).not.toHaveBeenCalled();
    });
  });

  describe('dev-mode warnings (§ 11)', () => {
    let warn: MockInstance<typeof console.warn>;

    beforeEach(() => {
      warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
      warn.mockRestore();
    });

    function warnings(text: string): number {
      return warn.mock.calls.filter(([message]: unknown[]) => String(message).includes(text))
        .length;
    }

    it('warns once about repeated ids in order', async () => {
      await setUp((h) => h.order.set(['age', 'name', 'age']));

      host.order.set(['age', 'age', 'name', 'name']);
      await settle();

      expect(warnings('order repeats')).toBe(1);
    });

    it('warns once about visible: false on a column the user cannot hide', async () => {
      await setUp((h) =>
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'age' || c.id === 'name' ? { ...c, visible: false } : c)),
        ),
      );

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(warnings('visible: false')).toBe(1);
    });

    it('does not warn for a valid definition', async () => {
      await setUp((h) => {
        h.order.set(['city', 'name']);
        h.columns.update((columns) =>
          columns.map((c) => (c.id === 'city' ? { ...c, visible: false } : c)),
        );
      });

      expect(warn).not.toHaveBeenCalled();
    });
  });
});
