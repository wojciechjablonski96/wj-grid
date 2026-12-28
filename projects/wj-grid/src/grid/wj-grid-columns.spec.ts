import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid-angular';
import type { MockInstance } from 'vitest';
import { userEvent } from 'vitest/browser';
import { settle, headers, cell, active, gridElement, useGrid } from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * The column order and the user's visibility, driven from outside, in a real
 * browser.
 */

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

let fixture: ComponentFixture<ColumnsHost>;
let host: ColumnsHost;
let grid: HTMLElement;

async function setUp(configure: (h: ColumnsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ColumnsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function table(): HTMLElement {
  return grid.querySelector('[role=grid]') as HTMLElement;
}

/** The first data row's cells, as [aria-colindex, text], in DOM order. */
function firstRow(): string[][] {
  const row = grid.querySelector('[aria-rowindex="2"]')!;
  return Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (child) => [
    child.getAttribute('aria-colindex')!,
    child.textContent!.trim(),
  ]);
}

describe('WjGrid order and visibility', () => {
  describe('order', () => {
    it('shows the declared order when order is empty', async () => {
      await setUp();

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('reorders headers and cells, DOM order and aria-colindex', async () => {
      await setUp((host) => host.order.set(['city', 'name', 'id', 'age']));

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

    it('places a new declared column by its declared neighbours', async () => {
      await setUp((host) => host.order.set(['city', 'age', 'name']));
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
      await setUp((host) => {
        host.order.set(['city', 'age']);
        host.visibility.set({ city: false });
      });

      host.columns.update((columns) => columns.slice(1));
      await settle();

      expect(host.writes).toEqual([]);
    });
  });

  describe('visibility', () => {
    it('hides a hideable column declared visible: false', async () => {
      await setUp((host) =>
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'city' ? { ...column, visible: false } : column)),
        ),
      );

      expect(headers()).toEqual(['Name', 'Age', 'Id']);
      expect(table().getAttribute('aria-colcount')).toBe('3');
    });

    it('shows a column declared hidden when the user chose to show it', async () => {
      await setUp((host) => {
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'city' ? { ...column, visible: false } : column)),
        );
        host.visibility.set({ city: true });
      });

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('hides a column the user hid, and counts only the shown columns', async () => {
      await setUp((host) => host.visibility.set({ id: false }));

      expect(headers()).toEqual(['Name', 'Age', 'City']);
      expect(table().getAttribute('aria-colcount')).toBe('3');
    });

    it('ignores and keeps entries of columns that cannot be hidden, and of unknown ids', async () => {
      const visibility = { name: false, age: false, ghost: false };
      await setUp((host) => host.visibility.set(visibility));

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(host.visibility()).toBe(visibility);
    });

    it('never hides the always-shown column, even when hideable', async () => {
      await setUp((host) => {
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'name' ? { ...column, hideable: true } : column)),
        );
        host.visibility.set({ name: false });
      });

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('hideBelow wins over a choice to show', async () => {
      await setUp((host) => {
        host.width.set('30rem');
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'city' ? { ...column, hideBelow: 40 } : column)),
        );
        host.visibility.set({ city: true });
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
      await setUp((host) => {
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'age' ? { ...column, compare } : column)),
        );
        host.sort.set([{ columnId: 'age', direction: 'desc' }]);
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

  describe('dev-mode warnings', () => {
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
      await setUp((host) => host.order.set(['age', 'name', 'age']));

      host.order.set(['age', 'age', 'name', 'name']);
      await settle();

      expect(warnings('order repeats')).toBe(1);
    });

    it('warns once about visible: false on a column the user cannot hide', async () => {
      await setUp((host) =>
        host.columns.update((columns) =>
          columns.map((column) =>
            column.id === 'age' || column.id === 'name' ? { ...column, visible: false } : column,
          ),
        ),
      );

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(warnings('visible: false')).toBe(1);
    });

    it('does not warn for a valid definition', async () => {
      await setUp((host) => {
        host.order.set(['city', 'name']);
        host.columns.update((columns) =>
          columns.map((column) => (column.id === 'city' ? { ...column, visible: false } : column)),
        );
      });

      expect(warn).not.toHaveBeenCalled();
    });
  });
});
