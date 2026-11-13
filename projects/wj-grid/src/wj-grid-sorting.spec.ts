import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridDensity,
  WjGridIntl,
  WjGridSortKey,
} from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * Sorting in a real browser (docs/designs/wj-grid-260-sorting.md): header keys and pointer,
 * aria-sort, descriptions, announcements, header height, and when the rows are re-sorted.
 * The grid is 27.5 rem tall.
 */

interface Person {
  id: number;
  name: string;
  age: number;
  city: string;
}

const PEOPLE: Person[] = [
  { id: 0, name: 'Carla', age: 30, city: 'Roma' },
  { id: 1, name: 'anna', age: 25, city: 'Milano' },
  { id: 2, name: 'Bruno', age: 30, city: 'Bari' },
  { id: 3, name: 'Dario', age: 41, city: 'Ancona' },
];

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
      [density]="density()"
      [(sort)]="sort"
    />
  `,
})
class SortHost {
  readonly cityCompare = vi.fn((a: unknown, b: unknown) => String(a).localeCompare(String(b)));
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, rowHeader: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      sortable: true,
      hideBelow: 30,
      compare: (a, b) => this.cityCompare(a, b),
    },
  ]);
  readonly rows = signal<readonly Person[]>(PEOPLE);
  readonly rowId = (row: Person): number => row.id;
  readonly density = signal<WjGridDensity>('comfortable');
  readonly width = signal('50rem');
  readonly sort = signal<readonly WjGridSortKey[]>([]);
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<SortHost>;
let host: SortHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: SortHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SortHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = fixture.nativeElement.querySelector('wj-grid');
}

function headerCell(name: string): HTMLElement {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role=columnheader]')).find(
    (h) => h.textContent!.trim() === name,
  )!;
}

function names(): string[] {
  return Array.from(grid.querySelectorAll('.sizer [role=row]'))
    .sort(
      (a, b) => Number(a.getAttribute('aria-rowindex')) - Number(b.getAttribute('aria-rowindex')),
    )
    .map((row) => row.querySelector('[data-col="0"]')!.textContent!.trim());
}

function announcement(): string {
  return grid.querySelector('[aria-live="polite"][aria-atomic="true"]')!.textContent!.trim();
}

function description(header: HTMLElement): string {
  return header
    .getAttribute('aria-describedby')!
    .split(' ')
    .map((id) => grid.querySelector(`[id="${id}"]`)!.textContent!.trim())
    .join(' | ');
}

/** Focuses a header by keyboard, from the first data cell, without clicking it. */
async function focusHeader(col: number): Promise<void> {
  await userEvent.click(grid.querySelector('[aria-rowindex="2"] [data-col="0"]')!);
  await userEvent.keyboard('{ArrowUp}');
  for (let i = 0; i < col; i++) {
    await userEvent.keyboard('{ArrowRight}');
  }
  await settle();
}

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await settle();
}

describe('WjGrid sorting', () => {
  describe('CUJ 1: sort by keyboard (WCAG 2.1.1, 4.1.3)', () => {
    it('Enter sorts ascending, again descending, focus stays on the header', async () => {
      await setUp();
      await focusHeader(0);

      await press('{Enter}');
      expect(host.sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
      expect(names()).toEqual(['anna', 'Bruno', 'Carla', 'Dario']);
      expect(headerCell('Name').getAttribute('aria-sort')).toBe('ascending');
      expect(announcement()).toBe('Sorted by Name, ascending');
      expect(document.activeElement).toBe(headerCell('Name'));

      await press('{Enter}');
      expect(names()).toEqual(['Dario', 'Carla', 'Bruno', 'anna']);
      expect(headerCell('Name').getAttribute('aria-sort')).toBe('descending');
      expect(announcement()).toBe('Sorted by Name, descending');
    });

    it('a held Enter sorts once', async () => {
      await setUp();
      await focusHeader(0);
      const header = headerCell('Name');

      header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      header.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }),
      );
      await settle();

      expect(host.sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
    });

    it('Enter on a header that does not sort does nothing', async () => {
      await setUp();
      await focusHeader(2);

      await press('{Enter}');

      expect(host.sort()).toEqual([]);
    });
  });

  describe('CUJ 2: several keys, then the input order (WCAG 1.3.1)', () => {
    it('Shift+Enter adds a key, shows and describes its position', async () => {
      await setUp();
      await focusHeader(1);
      await press('{Enter}');
      await press('{ArrowLeft}');

      await press('{Shift>}{Enter}{/Shift}');

      expect(host.sort()).toEqual([
        { columnId: 'age', direction: 'asc' },
        { columnId: 'name', direction: 'asc' },
      ]);
      expect(names()).toEqual(['anna', 'Bruno', 'Carla', 'Dario']);
      expect(announcement()).toBe('Sorted by Age, ascending, then by Name, ascending');
      expect(headerCell('Age').getAttribute('aria-sort')).toBe('ascending');
      expect(headerCell('Name').hasAttribute('aria-sort')).toBe(false);
      const indicator = headerCell('Name').querySelector('.sort-indicator')!;
      expect(indicator.getAttribute('data-sort-position')).toBe('2');
      // Sortable headers also have a menu (#265), so they carry its hint too.
      const hints = 'Enter to sort, Shift+Enter to add a sort key | ' + WJ_GRID_EN.texts.menuHint;
      expect(description(headerCell('Name'))).toBe(hints + ' | sort key 2, ascending');
      expect(description(headerCell('Age'))).toBe(hints);
      // The digit is drawn by CSS: the header's text, and so its tooltip, stays the header.
      expect(headerCell('Name').textContent!.trim()).toBe('Name');
    });

    it('removing the last key with Shift+Enter brings back the input order', async () => {
      await setUp((h) => h.sort.set([{ columnId: 'name', direction: 'desc' }]));
      await focusHeader(0);

      await press('{Shift>}{Enter}{/Shift}');

      expect(host.sort()).toEqual([]);
      expect(names()).toEqual(['Carla', 'anna', 'Bruno', 'Dario']);
      expect(announcement()).toBe('Not sorted');
    });

    it('announces the same sort again', async () => {
      await setUp();
      await focusHeader(0);
      await press('{Enter}');
      await press('{Enter}');
      await press('{Enter}');
      const first = announcement();
      host.sort.set([]);
      await settle();

      await press('{Enter}');

      expect(announcement()).toBe(first);
      const region = grid.querySelector('[aria-atomic="true"]')!;
      expect(region.textContent).not.toBe(first);
    });
  });

  describe('CUJ 3: sort with the pointer (D6)', () => {
    it('click and Shift+click sort, focus the header, select no text', async () => {
      await setUp();

      await userEvent.click(headerCell('Name'));
      await userEvent.click(headerCell('Age'), { modifiers: ['Shift'] } as never);
      await settle();

      expect(host.sort()).toEqual([
        { columnId: 'name', direction: 'asc' },
        { columnId: 'age', direction: 'asc' },
      ]);
      expect(document.activeElement).toBe(headerCell('Age'));
      expect(document.getSelection()?.toString()).toBe('');
      expect(getComputedStyle(headerCell('Age')).userSelect).toBe('none');
    });

    it('does not sort when the press started elsewhere, or on the resize handle', async () => {
      await setUp((h) =>
        h.columns.update((cs) => cs.map((c) => (c.id === 'name' ? { ...c, resizable: true } : c))),
      );
      const header = headerCell('Name');
      grid
        .querySelector('[aria-rowindex="2"] [data-col="1"]')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      header.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      await settle();
      expect(host.sort()).toEqual([]);

      // A click on the handle (data-wj-grid-no-sort) enters resize mode instead (#261).
      await userEvent.click(header.querySelector('.resize-handle')!);
      await settle();

      expect(host.sort()).toEqual([]);
      expect(grid.querySelector('.header')!.classList).toContain('resize-mode');
    });

    it('sorts on a click with no press before it, as a screen reader sends', async () => {
      await setUp();

      headerCell('Name').click();
      await settle();

      expect(host.sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
    });
  });

  describe('CUJ 4 / Goal 5: a focused row moves (WCAG 2.4.3)', () => {
    it('keeps focus on the row by key, does not scroll, announces nothing', async () => {
      await setUp();
      await userEvent.click(grid.querySelector('[aria-rowindex="3"] [data-col="1"]')!);
      await settle();
      const scrollTop = grid.scrollTop;

      host.sort.set([{ columnId: 'name', direction: 'desc' }]);
      await settle();

      // anna (id 1) was the second row; descending by name it is the last.
      expect(document.activeElement!.closest('[role=row]')!.getAttribute('aria-rowindex')).toBe(
        '5',
      );
      expect(document.activeElement!.textContent!.trim()).toBe('25');
      expect(grid.scrollTop).toBe(scrollTop);
      expect(announcement()).toBe('');
    });
  });

  describe('Goal 6: header height (D7, WCAG 2.5.8)', () => {
    it('is at least 48 px of cell with a sortable column, the row height otherwise', async () => {
      await setUp();
      expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(49);

      host.density.set('spacious');
      await settle();
      expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(56);

      host.density.set('comfortable');
      host.columns.update((cs) => cs.map((c) => ({ ...c, sortable: false })));
      await settle();
      expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(40);
    });

    it('follows the root font size', async () => {
      await setUp();
      document.documentElement.style.fontSize = '32px';
      await settle();
      try {
        expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(98);
      } finally {
        document.documentElement.style.fontSize = '';
      }
    });
  });

  describe('Goal 2 and § 2: when the rows are sorted', () => {
    it('sorts by a column hidden by hideBelow', async () => {
      await setUp((h) => {
        h.width.set('20rem');
        h.sort.set([{ columnId: 'city', direction: 'asc' }]);
      });

      expect(headerCell('City')).toBeUndefined();
      expect(names()).toEqual(['Dario', 'Bruno', 'anna', 'Carla']);
    });

    it('does not re-sort on a resize across hideBelow, nor for an equal sort', async () => {
      await setUp((h) => h.sort.set([{ columnId: 'city', direction: 'asc' }]));
      const calls = host.cityCompare.mock.calls.length;
      expect(calls).toBeGreaterThan(0);

      host.width.set('20rem');
      await settle();
      host.sort.set([
        { columnId: 'city', direction: 'asc' },
        { columnId: 'gone', direction: 'asc' },
      ]);
      await settle();

      expect(host.cityCompare.mock.calls.length).toBe(calls);
    });

    it('re-sorts text columns when the locale changes (CUJ 5)', async () => {
      await setUp((h) => {
        h.rows.set([
          { id: 0, name: 'Zeno', age: 1, city: '' },
          { id: 1, name: 'Örtel', age: 2, city: '' },
        ]);
        h.sort.set([{ columnId: 'name', direction: 'asc' }]);
      });
      expect(names()).toEqual(['Örtel', 'Zeno']);
      const intl = TestBed.inject(WjGridIntl);

      // Swedish puts Ö after Z.
      intl.use({ locale: 'sv', texts: WJ_GRID_EN.texts });
      await settle();
      try {
        expect(names()).toEqual(['Zeno', 'Örtel']);
      } finally {
        intl.use(WJ_GRID_EN);
      }
    });

    it('describes no header and renders no hint without a sortable column', async () => {
      await setUp((h) => h.columns.update((cs) => cs.map((c) => ({ ...c, sortable: false }))));

      expect(grid.querySelector('[aria-describedby]')).toBeNull();
      expect(grid.querySelector('.sort-indicator')).toBeNull();
    });
  });
});
