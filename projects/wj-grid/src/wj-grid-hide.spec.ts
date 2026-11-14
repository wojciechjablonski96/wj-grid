import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * Columns that hide below a width of the grid (docs/designs/wj-grid-259-phone-layout.md),
 * in a real browser: the grid measures its own border box. The grid is 27.5 rem tall.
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
      [order]="order()"
      [rows]="rows()"
      [rowId]="rowId"
    />
  `,
})
class HideHost {
  /** Name always stays; Age hides below 26 rem, City below 38 rem. */
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', hideBelow: 26 },
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
    { id: 'city', header: 'City', field: 'city', hideBelow: 38 },
  ]);
  readonly rows = signal<readonly Person[]>(people(100));
  readonly rowId = (row: Person): number => row.id;
  readonly width = signal('50rem');
  readonly order = signal<readonly string[]>([]);
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<HideHost>;
let host: HideHost;
let grid: HTMLElement;

/** Lets the resize observer report and the grid render what it reported. */
async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: HideHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(HideHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = fixture.nativeElement.querySelector('wj-grid');
}

async function resize(width: string): Promise<void> {
  host.width.set(width);
  await settle();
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

describe('WjGrid hideBelow', () => {
  afterEach(() => {
    document.documentElement.style.fontSize = '';
  });

  describe('Goal 1 / CUJ 1: a column hides below its width (WCAG 1.3.1, 1.4.10)', () => {
    it('shows every column when the grid is wide enough', async () => {
      await setUp();

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(table().getAttribute('aria-colcount')).toBe('4');
    });

    it('hides at a width just below the threshold, not at the threshold', async () => {
      await setUp((h) => h.width.set('38rem'));
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);

      await resize('37.9rem');
      expect(headers()).toEqual(['Name', 'Age', 'Id']);

      await resize('25.9rem');
      expect(headers()).toEqual(['Name', 'Id']);
    });

    it('shows the columns again when the grid widens', async () => {
      await setUp((h) => h.width.set('20rem'));
      expect(headers()).toEqual(['Name', 'Id']);

      await resize('40rem');

      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('#262 D14: still hides with a saved order', async () => {
      await setUp((h) => {
        h.width.set('30rem');
        h.order.set(['city', 'id', 'age', 'name']);
      });

      expect(headers()).toEqual(['Id', 'Age', 'Name']);
    });

    it('counts and indexes only the shown columns', async () => {
      await setUp((h) => h.width.set('30rem'));

      expect(table().getAttribute('aria-colcount')).toBe('3');
      const row = grid.querySelector('[aria-rowindex="2"]')!;
      const indices = Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (c) => [
        c.getAttribute('aria-colindex'),
        c.textContent!.trim(),
      ]);
      expect(indices).toEqual([
        ['1', 'P0'],
        ['2', '0'],
        ['3', '0'],
      ]);
    });

    it('sizes the table from the shown columns only', async () => {
      await setUp((h) => h.width.set('20rem'));

      // Name and Id at the default minimum width of 5 rem each.
      expect(table().style.minWidth).toBe('10rem');
    });

    it('takes its width from its parent, not from its columns', async () => {
      await setUp();

      expect(getComputedStyle(grid).contain).toContain('inline-size');
    });
  });

  describe('Goal 2 / CUJ 3: the width is in rem (WCAG 1.4.4)', () => {
    it('hides by rem when the root font size doubles at the same pixel width', async () => {
      await setUp((h) => h.width.set('640px'));
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);

      document.documentElement.style.fontSize = '32px';
      await settle();

      // 640 px is now 20 rem.
      expect(headers()).toEqual(['Name', 'Id']);
    });

    it('does not cross a threshold when the vertical scrollbar appears', async () => {
      await setUp((h) => {
        h.width.set('38rem');
        h.rows.set(people(1));
      });
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);

      host.rows.set(people(100));
      await settle();

      expect(grid.scrollHeight).toBeGreaterThan(grid.clientHeight);
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    });

    it('keeps the rendered cells when a resize crosses no threshold', async () => {
      await setUp((h) => h.width.set('45rem'));
      const before = cell(2, 3);

      await resize('42rem');

      expect(cell(2, 3)).toBe(before);
    });
  });

  describe('Goal 3 / CUJ 2: focus survives a column hiding (WCAG 2.4.3, 2.4.11)', () => {
    it('moves focus to the column now at its place, on the same row, without scrolling', async () => {
      await setUp();
      await userEvent.click(cell(6, 3));
      await userEvent.keyboard('{ArrowDown}');
      await settle();
      expect(active()).toBe(cell(7, 3));
      const scrollTop = grid.scrollTop;

      await resize('30rem');

      // City (index 3) is gone: the last shown column, Id, takes the focus.
      expect(active()).toBe(cell(7, 2));
      expect(active().textContent!.trim()).toBe('5');
      expect(grid.scrollTop).toBe(scrollTop);
      expect(grid.querySelectorAll('[data-wj-grid-cell][tabindex="0"]')).toHaveLength(1);
    });

    it('keeps focus on the same column when another one hides', async () => {
      await setUp();
      await userEvent.click(cell(3, 2));
      await settle();

      await resize('20rem');

      // Id moves from index 2 to index 1 and keeps the focus.
      expect(active()).toBe(cell(3, 1));
      expect(active().textContent!.trim()).toBe('1');
    });
  });

  describe('CUJ 4: keys skip hidden columns (WCAG 2.1.1)', () => {
    it('moves with End and ArrowLeft over the shown columns only', async () => {
      await setUp((h) => h.width.set('20rem'));
      await userEvent.click(cell(2, 0));
      await settle();

      await userEvent.keyboard('{End}');
      expect(active()).toBe(cell(2, 1));
      expect(active().textContent!.trim()).toBe('0');

      await userEvent.keyboard('{ArrowLeft}');
      expect(active()).toBe(cell(2, 0));
    });
  });

  describe('Goal 4: the grid never loses all its columns', () => {
    it('keeps the row-header column when every threshold is above the width', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await setUp((h) => {
        h.width.set('20rem');
        h.columns.set([
          { id: 'age', header: 'Age', field: 'age', hideBelow: 50 },
          { id: 'name', header: 'Name', field: 'name', rowHeader: true, hideBelow: 50 },
        ]);
      });

      expect(headers()).toEqual(['Name']);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('column "name" never hides'));
      warn.mockRestore();
    });

    it('keeps the first column when no column is a row header', async () => {
      await setUp((h) => {
        h.width.set('20rem');
        h.columns.set([
          { id: 'age', header: 'Age', field: 'age', hideBelow: 50 },
          { id: 'name', header: 'Name', field: 'name', hideBelow: 50 },
        ]);
      });

      expect(headers()).toEqual(['Age']);
    });
  });
});
