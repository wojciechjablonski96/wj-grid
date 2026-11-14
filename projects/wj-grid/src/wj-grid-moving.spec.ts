import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridColumn } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * Move mode in the grid (#262, PR 3; docs/designs/wj-grid-262-column-reorder.md § 6, D8, D15,
 * CUJ 2-4), in a real browser. The key table on its own is in column-order.spec.ts.
 */

const T = WJ_GRID_EN.texts;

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
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="People"
        [style.height.rem]="27.5"
        [style.width]="'50rem'"
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [reorderColumns]="true"
        [(order)]="order"
        [(visibility)]="visibility"
        [(widths)]="widths"
        (orderChange)="writes.push('order')"
        (widthsChange)="writes.push('widths')"
      />
    </div>
  `,
})
class MovingHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, resizable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true },
  ]);
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly writes: string[] = [];
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<MovingHost>;
let host: MovingHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: MovingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(MovingHost);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = fixture.nativeElement.querySelector('wj-grid');
}

function headers(): string[] {
  return Array.from(grid.querySelectorAll('[role=columnheader]'), (h) => h.textContent!.trim());
}

function headerCell(name: string): HTMLElement {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role=columnheader]')).find(
    (h) => h.textContent!.trim() === name,
  )!;
}

function bodyCell(row: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`[role=gridcell][data-row="${row + 1}"]`)!;
}

function item(label: string): HTMLElement | undefined {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role^=menuitem]')).find(
    (i) => i.textContent!.trim() === label,
  );
}

function announcement(): string {
  return grid.querySelector('[aria-live="polite"][aria-atomic="true"]')!.textContent!.trim();
}

function active(): HTMLElement {
  return document.activeElement as HTMLElement;
}

function inMode(): boolean {
  return grid.querySelector('.header')!.classList.contains('move-mode');
}

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await settle();
}

/** Focuses a header by keyboard, from the first data cell, without clicking it. */
async function focusHeader(col: number): Promise<void> {
  await userEvent.click(bodyCell(0));
  await userEvent.keyboard('{ArrowUp}');
  const next = host.dir() === 'rtl' ? '{ArrowLeft}' : '{ArrowRight}';
  for (let i = 0; i < col; i++) {
    await userEvent.keyboard(next);
  }
  await settle();
}

/** Move column from the header menu, opened by keyboard on the header at `col` (CUJ 2). */
async function startMove(col: number): Promise<void> {
  await focusHeader(col);
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(T.menuMove)!);
  await settle();
}

function pointer(target: Element, type: string, clientX: number, init: PointerEventInit = {}) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      isPrimary: true,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
      clientX,
      ...init,
    }),
  );
}

/** A tap on a header, a quarter of its width in from its left or right edge. */
async function tap(name: string, half: 'left' | 'right'): Promise<void> {
  const cell = headerCell(name);
  const rect = cell.getBoundingClientRect();
  const x = half === 'left' ? rect.left + rect.width / 4 : rect.right - rect.width / 4;
  pointer(cell, 'pointerdown', x, { pointerType: 'touch' });
  pointer(cell, 'pointerup', x, { pointerType: 'touch' });
  cell.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x }));
  await settle();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('WjGrid move mode', () => {
  describe('CUJ 2: move a column with the keyboard', () => {
    it('Move column outlines the header, keeps focus on it and announces the mode', async () => {
      await setUp();
      await startMove(2);
      expect(inMode()).toBe(true);
      expect(headerCell('Id').classList).toContain('moving');
      expect(active()).toBe(headerCell('Id'));
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      await expect.poll(announcement).toBe(T.moveStarted('Id', 3, 4));
    });

    it('each arrow moves one place, focus follows, Enter writes the order once', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
      expect(active()).toBe(headerCell('Id'));
      expect(inMode()).toBe(true);
      await expect.poll(announcement).toBe(T.columnPosition('Id', 2, 4));
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['Id', 'Name', 'Age', 'City']);
      expect(active()).toBe(headerCell('Id'));
      await expect.poll(announcement).toBe(T.columnPosition('Id', 1, 4));
      expect(host.writes).toEqual([]);

      await press('{Enter}');
      expect(inMode()).toBe(false);
      expect(headerCell('Id').classList).not.toContain('moving');
      expect(host.order()).toEqual(['id', 'name', 'age', 'city']);
      expect(host.writes).toEqual(['order']);
      expect(announcement()).toBe(T.columnMoved('Id', 1, 4));
      expect(active()).toBe(headerCell('Id'));
    });

    it('ArrowRight moves towards the end; Home and End go to the first and last place', async () => {
      await setUp();
      await startMove(1);
      await press('{ArrowRight}');
      expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
      await press('{End}');
      expect(headers()).toEqual(['Name', 'Id', 'City', 'Age']);
      await expect.poll(announcement).toBe(T.columnPosition('Age', 4, 4));
      await press('{Home}');
      expect(headers()).toEqual(['Age', 'Name', 'Id', 'City']);
      expect(active()).toBe(headerCell('Age'));
      await expect.poll(announcement).toBe(T.columnPosition('Age', 1, 4));
    });

    it('at the first place an arrow moves nothing and says the place again at once', async () => {
      await setUp();
      await startMove(0);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(announcement()).toBe(T.columnPosition('Name', 1, 4));
      expect(inMode()).toBe(true);
    });

    it('Escape puts the column back, says so and writes nothing', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowLeft}{ArrowLeft}');
      await press('{Escape}');
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(inMode()).toBe(false);
      expect(announcement()).toBe(T.moveCancelled('Id', 3, 4));
      expect(host.writes).toEqual([]);
      expect(active()).toBe(headerCell('Id'));
    });

    it('Enter with the column back in place writes and says nothing', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowLeft}{ArrowRight}');
      await press('{Enter}');
      expect(inMode()).toBe(false);
      await delay(400);
      expect(host.writes).toEqual([]);
      expect(announcement()).toBe('');
    });

    it('Tab keeps the order shown and lets focus leave', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowRight}');
      await press('{Tab}');
      expect(inMode()).toBe(false);
      expect(host.order()).toEqual(['name', 'age', 'city', 'id']);
      expect(host.writes).toEqual(['order']);
      expect(active()).not.toBe(headerCell('Id'));
    });

    it('opens no menu: Alt+ArrowDown is ignored', async () => {
      await setUp();
      await startMove(1);
      await press('{Alt>}{ArrowDown}{/Alt}');
      expect(item(T.menuMove)).toBeUndefined();
      expect(inMode()).toBe(true);
    });
  });

  describe('CUJ 3 and 4: tap to place', () => {
    it('a tap on the right half of another header places the column after it, without sorting', async () => {
      await setUp();
      await startMove(3);
      await tap('Name', 'right');
      expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
      expect(inMode()).toBe(false);
      expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
      expect(host.writes).toEqual(['order']);
      expect(headerCell('Name').getAttribute('aria-sort')).not.toBe('ascending');
      expect(announcement()).toBe(T.columnMoved('City', 2, 4));
    });

    it('a tap on the left half places the column before it', async () => {
      await setUp();
      await startMove(0);
      await tap('City', 'left');
      expect(headers()).toEqual(['Age', 'Id', 'Name', 'City']);
      expect(host.writes).toEqual(['order']);
    });

    it('a pan moves nothing and keeps the mode', async () => {
      await setUp();
      await startMove(3);
      const name = headerCell('Name');
      const x = name.getBoundingClientRect().left + 8;
      pointer(name, 'pointerdown', x, { pointerType: 'touch' });
      pointer(name, 'pointermove', x - 40, { pointerType: 'touch' });
      pointer(name, 'pointercancel', x - 40, { pointerType: 'touch' });
      await settle();
      expect(inMode()).toBe(true);
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(host.writes).toEqual([]);
    });

    it('a click on the moving header keeps the order shown, without sorting', async () => {
      await setUp();
      await startMove(1);
      await press('{ArrowRight}');
      await userEvent.click(headerCell('Age'));
      await settle();
      expect(inMode()).toBe(false);
      expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
      expect(headerCell('Age').getAttribute('aria-sort')).not.toBe('ascending');
    });

    it('a click on a data cell keeps the order shown', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowLeft}');
      await userEvent.click(bodyCell(3));
      await settle();
      expect(inMode()).toBe(false);
      expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
      expect(host.writes).toEqual(['order']);
    });

    it('a press on a resize handle keeps the order shown and starts no resize', async () => {
      await setUp();
      await startMove(0);
      await press('{ArrowRight}');
      const handle = headerCell('Age').querySelector<HTMLElement>('.resize-handle')!;
      const x = handle.getBoundingClientRect().left + 2;
      pointer(handle, 'pointerdown', x);
      pointer(handle, 'pointermove', x + 60);
      pointer(handle, 'pointerup', x + 60);
      await settle();
      expect(inMode()).toBe(false);
      expect(host.order()).toEqual(['age', 'name', 'id', 'city']);
      expect(grid.querySelector('.header')!.classList).not.toContain('resize-mode');
      expect(host.writes).toEqual(['order']);
    });
  });

  describe('the order around the mode', () => {
    it('moves across a hidden column (Goal 3)', async () => {
      await setUp((h) => h.visibility.set({ id: false }));
      await startMove(2);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['Name', 'City', 'Age']);
      await expect.poll(announcement).toBe(T.columnPosition('City', 2, 3));
      await press('{Enter}');
      expect(host.order()).toEqual(['name', 'city', 'age', 'id']);
    });

    it('ends without a word when the app removes the column', async () => {
      await setUp();
      await startMove(3);
      host.columns.update((columns) => columns.filter((c) => c.id !== 'city'));
      await settle();
      expect(inMode()).toBe(false);
      await delay(400);
      expect(announcement()).toBe('');
      expect(host.writes).toEqual([]);
    });

    it('keeps the pending move when the app writes order', async () => {
      await setUp();
      await startMove(2);
      await press('{ArrowLeft}');
      host.order.set(['city', 'name', 'age', 'id']);
      await settle();
      expect(inMode()).toBe(true);
      expect(headers()).toEqual(['City', 'Name', 'Id', 'Age']);
      await press('{Enter}');
      expect(host.order()).toEqual(['city', 'name', 'id', 'age']);
    });

    it('mirrors the arrows and the halves in RTL', async () => {
      await setUp((h) => h.dir.set('rtl'));
      await startMove(2);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['Name', 'Age', 'City', 'Id']);
      await press('{Escape}');
      await startMove(3);
      // In RTL the left half of a header is its end: City goes after Name.
      await tap('Name', 'left');
      expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
    });
  });
});
