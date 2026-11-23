import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridApi, WjGridColumn, WjGridPin } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * Column pinning in the grid (#263; docs/designs/wj-grid-263-column-pinning.md, CUJ 1-7, D3-D10,
 * D12, D14), in a real browser. The pure functions are in column-pinning.spec.ts.
 */

const T = WJ_GRID_EN.texts;

interface Item {
  id: number;
  name: string;
}

function items(count: number): Item[] {
  return Array.from({ length: count }, (_, i) => ({ id: i, name: `N${i}` }));
}

function column(id: string, header: string, width: number): WjGridColumn<Item> {
  return { id, header, value: (row) => `${header}${row.id}`, width, hideable: true };
}

@Component({
  imports: [WjGrid],
  template: `
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="Items"
        [style.height.rem]="27.5"
        [style.width.rem]="width()"
        [columns]="columns()"
        [rows]="rows"
        [rowId]="rowId"
        [reorderColumns]="true"
        [pinColumns]="pinColumns()"
        [(order)]="order"
        [(visibility)]="visibility"
        [(widths)]="widths"
        [(pinning)]="pinning"
        (orderChange)="writes.push('order')"
        (visibilityChange)="writes.push('visibility')"
        (widthsChange)="writes.push('widths')"
        (pinningChange)="writes.push('pinning')"
        (apiReady)="api = $event"
      />
    </div>
  `,
})
class PinningHost {
  readonly columns = signal<readonly WjGridColumn<Item>[]>([
    { ...column('name', 'Name', 10), hideable: false, rowHeader: true, pinned: 'start' },
    column('a', 'A', 10),
    column('b', 'B', 10),
    column('c', 'C', 10),
    column('d', 'D', 10),
    column('unit', 'Unit', 8),
  ]);
  readonly rows = items(20);
  readonly rowId = (row: Item): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly width = signal(40);
  readonly pinColumns = signal(true);
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly writes: string[] = [];
  api: WjGridApi<Item> | undefined;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<PinningHost>;
let host: PinningHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: PinningHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(PinningHost);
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

/** The cell of `row` (0-based) under the header `name`. */
function bodyCell(row: number, name: string): HTMLElement {
  const col = headerCell(name).dataset['col'];
  return grid.querySelector<HTMLElement>(`[data-row="${row + 1}"][data-col="${col}"]`)!;
}

function stuck(): string[] {
  return Array.from(grid.querySelectorAll('[role=columnheader].stuck'), (h) =>
    h.textContent!.trim(),
  );
}

function announcement(): string {
  return grid.querySelector('[aria-live="polite"][aria-atomic="true"]')!.textContent!.trim();
}

function chooserButton(text: string): HTMLButtonElement {
  return Array.from(grid.querySelectorAll<HTMLButtonElement>('dialog .action')).find(
    (b) => b.textContent!.trim() === text,
  )!;
}

function chooserAnnouncement(): string {
  return grid.querySelector('dialog [aria-live=polite]')!.textContent!.trim();
}

/** A menu item by its label; an item with a hint is labelled by its label alone (#263 D8). */
function item(label: string): HTMLElement | undefined {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role^=menuitem]')).find((i) => {
    const labelledBy = i.getAttribute('aria-labelledby');
    const name = labelledBy ? i.querySelector(`#${labelledBy}`)!.textContent : i.textContent;
    return name!.trim() === label;
  });
}

function pinItems(): string[] {
  return [T.menuPinLeft, T.menuPinRight, T.menuUnpin].filter((label) => item(label) !== undefined);
}

/** The hint describing an item, or '' (#263 D8). */
function hintOf(menuItem: HTMLElement): string {
  const id = menuItem.getAttribute('aria-describedby');
  return id ? grid.querySelector(`#${id}`)!.textContent!.trim() : '';
}

/** Opens the header menu of `name` from the keyboard (Alt+ArrowDown). */
async function openMenu(name: string): Promise<void> {
  headerCell(name).focus();
  await settle();
  await press('{Alt>}{ArrowDown}{/Alt}');
}

async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await settle();
}

/** Move column from the header menu, opened by keyboard on the header at `col`. */
async function startMove(col: number): Promise<void> {
  await userEvent.click(bodyCell(0, 'Name'));
  await userEvent.keyboard('{ArrowUp}');
  for (let i = 0; i < col; i++) {
    await userEvent.keyboard('{ArrowRight}');
  }
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(T.menuMove)!);
  await settle();
}

async function scrollTo(left: number): Promise<void> {
  grid.scrollLeft = left;
  grid.dispatchEvent(new Event('scroll'));
  await settle();
}

describe('WjGrid column pinning', () => {
  describe('CUJ 1: the app pins the row header', () => {
    it('keeps the declared column in place in the header and the rows while scrolling', async () => {
      await setUp();
      expect(stuck()).toEqual(['Name']);
      const name = headerCell('Name');
      expect(name.classList).toContain('pin-edge');
      expect(name.dataset['pin']).toBe('start');
      expect(getComputedStyle(name).position).toBe('sticky');

      const headerBefore = name.getBoundingClientRect().left;
      const cellBefore = bodyCell(0, 'Name').getBoundingClientRect().left;
      const aBefore = headerCell('A').getBoundingClientRect().left;
      await scrollTo(200);

      expect(grid.scrollLeft).toBe(200);
      expect(name.getBoundingClientRect().left).toBeCloseTo(headerBefore, 0);
      expect(bodyCell(0, 'Name').getBoundingClientRect().left).toBeCloseTo(cellBefore, 0);
      expect(headerCell('A').getBoundingClientRect().left).toBeCloseTo(aBefore - 200, 0);
    });

    it('writes nothing on load', async () => {
      await setUp((h) => h.pinning.set({ unit: 'end' }));
      expect(stuck()).toEqual(['Name', 'Unit']);
      expect(host.writes).toEqual([]);
    });

    it('pads the scroll by the stuck widths (D12)', async () => {
      await setUp((h) => h.pinning.set({ unit: 'end' }));
      expect(grid.style.scrollPaddingInlineStart).toBe('10rem');
      expect(grid.style.scrollPaddingInlineEnd).toBe('8rem');
    });

    it('reveals a focused cell beside the stuck column, not under it', async () => {
      await setUp();
      await userEvent.click(bodyCell(0, 'Name'));
      await scrollTo(grid.scrollWidth);
      await press('{ArrowRight}');

      const a = bodyCell(0, 'A');
      expect(document.activeElement).toBe(a);
      const nameRight = bodyCell(0, 'Name').getBoundingClientRect().right;
      expect(a.getBoundingClientRect().left).toBeGreaterThanOrEqual(nameRight - 1);
    });
  });

  describe('groups (D3)', () => {
    it('puts pinned columns first and last in the DOM, with aria-colindex following', async () => {
      // 30 rem stuck: the grid needs 60 rem for both sides to stick.
      await setUp((h) => {
        h.width.set(60);
        h.pinning.set({ c: 'start', a: 'end' });
      });
      expect(headers()).toEqual(['Name', 'C', 'B', 'D', 'Unit', 'A']);
      expect(
        Array.from(grid.querySelectorAll('[role=columnheader]'), (h) =>
          h.getAttribute('aria-colindex'),
        ),
      ).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(stuck()).toEqual(['Name', 'C', 'A']);
      expect(headerCell('C').classList).toContain('pin-edge');
      expect(headerCell('Name').classList).not.toContain('pin-edge');
      expect(headerCell('C').style.insetInlineStart).toBe('10rem');
      expect(host.order()).toEqual([]);
    });

    it("unpins a declared column with 'none'", async () => {
      await setUp((h) => h.order.set(['a', 'name', 'b', 'c', 'd', 'unit']));
      expect(headers()).toEqual(['Name', 'A', 'B', 'C', 'D', 'Unit']);
      host.pinning.set({ name: 'none' });
      await settle();
      expect(headers()).toEqual(['A', 'Name', 'B', 'C', 'D', 'Unit']);
      expect(stuck()).toEqual([]);
    });

    it('ignores pinning without pinColumns (D2)', async () => {
      await setUp((h) => {
        h.pinColumns.set(false);
        h.pinning.set({ name: 'none', unit: 'start' });
      });
      expect(headers()).toEqual(['Name', 'A', 'B', 'C', 'D', 'Unit']);
      expect(stuck()).toEqual(['Name']);
    });
  });

  describe('CUJ 4: the grid becomes narrow (D5)', () => {
    it('pauses the end side, then sticks it again, writing nothing', async () => {
      await setUp((h) => h.pinning.set({ unit: 'end' }));
      expect(stuck()).toEqual(['Name', 'Unit']);

      host.width.set(30);
      await settle();
      await expect.poll(stuck).toEqual(['Name']);
      expect(headers().at(-1)).toBe('Unit');
      expect(grid.style.scrollPaddingInlineEnd).toBe('0rem');

      host.width.set(40);
      await settle();
      await expect.poll(stuck).toEqual(['Name', 'Unit']);
      expect(host.writes).toEqual([]);
      expect(host.pinning()).toEqual({ unit: 'end' });
    });
  });

  describe('CUJ 5: move a pinned column (D6)', () => {
    it('stays inside its pin group with the keyboard', async () => {
      await setUp((h) => h.pinning.set({ a: 'start' }));
      await startMove(1);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['A', 'Name', 'B', 'C', 'D', 'Unit']);
      await press('{ArrowLeft}');
      expect(headers()).toEqual(['A', 'Name', 'B', 'C', 'D', 'Unit']);
      await expect.poll(announcement).toBe(T.columnPosition('A', 1, 6));
      await press('{ArrowRight}');
      await press('{ArrowRight}');
      expect(headers()).toEqual(['Name', 'A', 'B', 'C', 'D', 'Unit']);
      await expect.poll(announcement).toBe(T.columnPosition('A', 2, 6));
      expect(host.pinning()).toEqual({ a: 'start' });
    });

    it('does not start a mouse drag while a column is stuck', async () => {
      await setUp();
      const cell = headerCell('B');
      const rect = cell.getBoundingClientRect();
      const init = { bubbles: true, isPrimary: true, button: 0, pointerId: 1 };
      const at = (x: number) => ({ ...init, pointerType: 'mouse', clientX: x });
      cell.dispatchEvent(new PointerEvent('pointerdown', at(rect.left + 10)));
      cell.dispatchEvent(new PointerEvent('pointermove', at(rect.right + 40)));
      cell.dispatchEvent(new PointerEvent('pointermove', at(rect.right + 80)));
      await settle();
      expect(grid.querySelector('.drop-line')).toBeNull();
      cell.dispatchEvent(new PointerEvent('pointerup', at(rect.right + 80)));
      await settle();
      expect(host.writes).toEqual([]);
    });
  });

  describe('CUJ 6: right-to-left', () => {
    it('sticks the start side at the right edge', async () => {
      await setUp((h) => h.dir.set('rtl'));
      const name = headerCell('Name');
      expect(name.getBoundingClientRect().left).toBeGreaterThan(
        headerCell('A').getBoundingClientRect().left,
      );
      const before = name.getBoundingClientRect().right;
      await scrollTo(-200);
      expect(grid.scrollLeft).toBe(-200);
      expect(name.getBoundingClientRect().right).toBeCloseTo(before, 0);
    });
  });

  describe('CUJ 7: Reset columns (D10)', () => {
    it('clears pinning with order and visibility, announcing once', async () => {
      await setUp((h) => {
        h.pinning.set({ name: 'none', unit: 'start' });
        h.visibility.set({ b: false });
      });
      expect(headers()).toEqual(['Unit', 'Name', 'A', 'C', 'D']);

      host.api!.openColumnChooser();
      await settle();
      await userEvent.click(chooserButton(T.chooserReset));
      await settle();

      expect(host.pinning()).toEqual({});
      expect(host.visibility()).toEqual({});
      expect(host.writes.sort()).toEqual(['pinning', 'visibility']);
      expect(headers()).toEqual(['Name', 'A', 'B', 'C', 'D', 'Unit']);
      expect(stuck()).toEqual(['Name']);
      expect(chooserAnnouncement()).toBe(T.columnsReset);
    });

    it('enables Reset when only pinning is set', async () => {
      await setUp((h) => h.pinning.set({ a: 'end' }));
      host.api!.openColumnChooser();
      await settle();
      expect(chooserButton(T.chooserReset).getAttribute('aria-disabled')).not.toBe('true');
    });
  });

  describe('CUJ 2: pin a column with the keyboard (PR 2, D7, D14)', () => {
    it('pins left, keeps focus on the header, announces and writes once', async () => {
      await setUp();
      await openMenu('A');
      expect(pinItems()).toEqual([T.menuPinLeft, T.menuPinRight]);
      expect(item(T.menuPinLeft)!.getAttribute('role')).toBe('menuitemradio');
      expect(item(T.menuPinLeft)!.getAttribute('aria-checked')).toBe('false');

      item(T.menuPinLeft)!.focus();
      await press('{Enter}');

      expect(host.pinning()).toEqual({ a: 'start' });
      expect(host.writes).toEqual(['pinning']);
      expect(stuck()).toEqual(['Name', 'A']);
      expect(document.activeElement).toBe(headerCell('A'));
      await expect.poll(announcement).toBe(T.columnPinnedLeft('A'));
    });

    it('offers Unpin on a pinned column, which goes back to its place in order', async () => {
      await setUp((h) => h.pinning.set({ c: 'start' }));
      expect(headers()).toEqual(['Name', 'C', 'A', 'B', 'D', 'Unit']);
      await openMenu('C');
      expect(pinItems()).toEqual([T.menuPinLeft, T.menuPinRight, T.menuUnpin]);
      expect(item(T.menuPinLeft)!.getAttribute('aria-checked')).toBe('true');

      await userEvent.click(item(T.menuUnpin)!);
      await settle();

      expect(host.pinning()).toEqual({ c: 'none' });
      expect(headers()).toEqual(['Name', 'A', 'B', 'C', 'D', 'Unit']);
      expect(document.activeElement).toBe(headerCell('C'));
      await expect.poll(announcement).toBe(T.columnUnpinned('C'));
    });

    it('does nothing for the checked side', async () => {
      await setUp();
      await openMenu('Name');
      expect(item(T.menuPinLeft)!.getAttribute('aria-checked')).toBe('true');

      await userEvent.click(item(T.menuPinLeft)!);
      await settle();

      expect(host.writes).toEqual([]);
      expect(grid.querySelector('[role=menu]')).toBeNull();
    });

    it('offers no pin item without pinColumns (D2)', async () => {
      await setUp((h) => h.pinColumns.set(false));
      await openMenu('A');
      expect(item(T.menuHide)).toBeDefined();
      expect(pinItems()).toEqual([]);
    });
  });

  describe('CUJ 3: pin from the glyph (PR 2)', () => {
    it('pins right with a pointer', async () => {
      await setUp();
      await userEvent.click(headerCell('B').querySelector<HTMLElement>('.menu-glyph')!);
      await settle();

      await userEvent.click(item(T.menuPinRight)!);
      await settle();

      expect(host.pinning()).toEqual({ b: 'end' });
      expect(headers()).toEqual(['Name', 'A', 'C', 'D', 'Unit', 'B']);
      expect(stuck()).toEqual(['Name', 'B']);
      await expect.poll(announcement).toBe(T.columnPinnedRight('B'));
    });
  });

  describe('CUJ 4: the menu on a narrow grid (PR 2, D8)', () => {
    it('shows a paused side on its checked radio, and disables a pin without room', async () => {
      await setUp((h) => {
        h.width.set(30);
        h.pinning.set({ unit: 'end' });
      });
      await expect.poll(stuck).toEqual(['Name']);

      await openMenu('Unit');
      const right = item(T.menuPinRight)!;
      expect(right.getAttribute('aria-checked')).toBe('true');
      expect(right.hasAttribute('aria-disabled')).toBe(false);
      expect(hintOf(right)).toBe(T.pinPaused);
      expect(item(T.menuUnpin)).toBeDefined();
      await press('{Escape}');

      await openMenu('A');
      for (const label of [T.menuPinLeft, T.menuPinRight]) {
        expect(item(label)!.getAttribute('aria-disabled')).toBe('true');
        expect(hintOf(item(label)!)).toBe(T.pinNoSpace);
      }
      await userEvent.click(item(T.menuPinLeft)!, { force: true });
      await settle();
      expect(host.writes).toEqual([]);
    });
  });

  describe('right-to-left in the menu (PR 2, D7)', () => {
    it('labels sides physically: Pin left writes end', async () => {
      await setUp((h) => h.dir.set('rtl'));
      await openMenu('Name');
      expect(item(T.menuPinRight)!.getAttribute('aria-checked')).toBe('true');
      await press('{Escape}');

      await openMenu('A');
      await userEvent.click(item(T.menuPinLeft)!);
      await settle();

      expect(host.pinning()).toEqual({ a: 'end' });
      expect(headers().at(-1)).toBe('A');
      await expect.poll(announcement).toBe(T.columnPinnedLeft('A'));
    });
  });

  describe('the chooser (PR 2, D9)', () => {
    it('says which side each pinned column sticks to', async () => {
      await setUp((h) => h.pinning.set({ unit: 'end' }));
      host.api!.openColumnChooser();
      await settle();

      const description = (id: string): string => {
        const box = grid.querySelector(`dialog [data-row="${id}"] input`)!;
        const ref = box.getAttribute('aria-describedby');
        return ref ? grid.querySelector(`#${ref}`)!.textContent!.trim() : '';
      };
      expect(description('name')).toBe(`${T.chooserCannotHide} · ${T.chooserPinnedLeft}`);
      expect(description('unit')).toBe(T.chooserPinnedRight);
      expect(description('a')).toBe('');
    });
  });
});
