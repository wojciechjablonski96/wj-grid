import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridApi, WjGridColumn } from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';

/*
 * Hide column, Columns… and the column chooser in the grid (#262, PR 2;
 * docs/designs/wj-grid-262-column-reorder.md, D10-D13, CUJ 1, 5, 8), in a real browser. The
 * chooser on its own is in column-chooser/wj-grid-column-chooser.spec.ts.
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
    <button id="open" type="button" (click)="api?.openColumnChooser()">Columns</button>
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width]="width()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [reorderColumns]="reorder()"
      [(order)]="order"
      [(visibility)]="visibility"
      [(widths)]="widths"
      (orderChange)="writes.push('order')"
      (visibilityChange)="writes.push('visibility')"
      (widthsChange)="writes.push('widths')"
      (apiReady)="api = $event; apiEmits = apiEmits + 1"
    />
  `,
})
class ChooserHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, resizable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city', hideable: true, hideBelow: 40 },
  ]);
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly width = signal('50rem');
  readonly reorder = signal(false);
  readonly order = signal<readonly string[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly writes: string[] = [];
  api: WjGridApi<Person> | undefined;
  apiEmits = 0;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

let fixture: ComponentFixture<ChooserHost>;
let host: ChooserHost;
let grid: HTMLElement;

async function settle(): Promise<void> {
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
  await nextFrame();
  await fixture.whenStable();
}

async function setUp(configure: (h: ChooserHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ChooserHost);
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

function glyph(name: string): HTMLElement | null {
  return headerCell(name).querySelector<HTMLElement>('.menu-glyph');
}

function item(label: string): HTMLElement | undefined {
  return Array.from(grid.querySelectorAll<HTMLElement>('[role^=menuitem]')).find(
    (i) => i.textContent!.trim() === label,
  );
}

function dialog(): HTMLDialogElement | null {
  return grid.querySelector('dialog');
}

function box(id: string): HTMLInputElement {
  return grid.querySelector<HTMLInputElement>(`[data-row="${id}"] input`)!;
}

function chooserButton(text: string): HTMLButtonElement {
  return Array.from(grid.querySelectorAll<HTMLButtonElement>('dialog .action')).find(
    (b) => b.textContent!.trim() === text,
  )!;
}

function announcement(): string {
  return grid.querySelector('[aria-live="polite"][aria-atomic="true"]')!.textContent!.trim();
}

function chooserAnnouncement(): string {
  return grid.querySelector('dialog [aria-live=polite]')!.textContent!.trim();
}

function active(): HTMLElement {
  return document.activeElement as HTMLElement;
}

async function choose(header: string, label: string): Promise<void> {
  await userEvent.click(glyph(header)!);
  await settle();
  await userEvent.click(item(label)!);
  await settle();
}

describe('WjGrid column chooser (#262)', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  describe('D10: which headers have a menu', () => {
    it('gives a menu to hideable columns and to the always-shown one', async () => {
      await setUp();

      expect(glyph('Name')).not.toBeNull();
      expect(glyph('Id')).not.toBeNull();
      expect(item(T.menuHide)).toBeUndefined();
      await userEvent.click(glyph('Name')!);
      await settle();
      // Name cannot hide: it only opens the chooser.
      expect(item(T.menuHide)).toBeUndefined();
      expect(item(T.menuColumns)).toBeDefined();
    });

    it('gives no Columns… and no menu to plain columns when nothing can change', async () => {
      await setUp((h) =>
        h.columns.set([
          { id: 'name', header: 'Name', field: 'name' },
          { id: 'city', header: 'City', field: 'city' },
        ]),
      );

      expect(glyph('Name')).toBeNull();
      expect(glyph('City')).toBeNull();
    });

    it('makes the header tall enough for a finger with only a hideable column', async () => {
      await setUp((h) =>
        h.columns.set([
          { id: 'name', header: 'Name', field: 'name' },
          { id: 'city', header: 'City', field: 'city', hideable: true },
        ]),
      );
      const row = grid.querySelector<HTMLElement>('[aria-rowindex="1"]')!;

      expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    });
  });

  describe('CUJ 1: Hide column, then Columns… to show it again', () => {
    it('hides, moves focus to the next header and announces', async () => {
      await setUp();

      await choose('Id', T.menuHide);

      expect(host.visibility()).toEqual({ id: false });
      expect(headers()).toEqual(['Name', 'Age', 'City']);
      expect(active()).toBe(headerCell('City'));
      await expect.poll(announcement).toBe(T.columnHidden('Id'));
    });

    it('moves focus to the previous header when the last one hides', async () => {
      await setUp();

      await choose('City', T.menuHide);

      expect(headers()).toEqual(['Name', 'Age', 'Id']);
      expect(active()).toBe(headerCell('Id'));
    });

    it('shows the column again from the chooser, and returns focus to the header', async () => {
      await setUp((h) => h.visibility.set({ id: false }));

      await choose('Name', T.menuColumns);
      expect(dialog()!.open).toBe(true);
      expect(box('id').checked).toBe(false);
      await userEvent.click(box('id'));
      await settle();

      expect(host.visibility()).toEqual({ id: true });
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(chooserAnnouncement()).toBe(T.columnShown('Id'));
      await userEvent.click(chooserButton(T.chooserDone));
      await settle();
      expect(dialog()).toBeNull();
      expect(active()).toBe(headerCell('Name'));
    });

    it('leaves Columns… on the always-shown column once every other column is hidden', async () => {
      await setUp((h) => h.visibility.set({ id: false, city: false }));

      expect(headers()).toEqual(['Name', 'Age']);
      await choose('Name', T.menuColumns);

      expect(dialog()!.open).toBe(true);
    });

    it('sends focus to the active cell when the opener header was hidden meanwhile', async () => {
      await setUp();

      await choose('Id', T.menuColumns);
      await userEvent.click(box('id'));
      await settle();
      await userEvent.click(chooserButton(T.chooserDone));
      await settle();

      expect(headers()).not.toContain('Id');
      expect(grid.contains(active())).toBe(true);
      expect(active().getAttribute('role')).toBe('columnheader');
    });

    it('does not open a header menu while the chooser is open', async () => {
      await setUp();

      await choose('Name', T.menuColumns);

      expect(grid.querySelector('[role=menu]')).toBeNull();
    });
  });

  describe('CUJ 5: the chooser from the app, on a narrow screen', () => {
    it('says when hideBelow hides a column, writes the choice, returns focus to the button', async () => {
      await setUp((h) => h.width.set('22.5rem'));
      const open = fixture.nativeElement.querySelector('#open') as HTMLButtonElement;

      await userEvent.click(open);
      await settle();

      expect(dialog()!.open).toBe(true);
      expect(headers()).not.toContain('City');
      const reason = box('city').getAttribute('aria-describedby')!;
      expect(grid.querySelector(`[id="${reason}"]`)!.textContent!.trim()).toBe(
        T.chooserHiddenForSpace,
      );
      await userEvent.click(box('city'));
      await settle();
      expect(host.visibility()).toEqual({ city: false });
      await userEvent.keyboard('{Escape}');
      await settle();
      expect(active()).toBe(open);
    });

    it('does nothing after the grid is destroyed', async () => {
      await setUp();
      const api = host.api!;

      fixture.destroy();

      expect(() => api.openColumnChooser()).not.toThrow();
    });
  });

  describe('D11: the API', () => {
    it('emits apiReady once', async () => {
      await setUp();
      host.rows.set(people(5));
      await settle();

      expect(host.apiEmits).toBe(1);
    });

    it('ignores a second call while the chooser is open', async () => {
      await setUp();

      host.api!.openColumnChooser();
      await settle();
      host.api!.openColumnChooser();
      await settle();

      expect(grid.querySelectorAll('dialog').length).toBe(1);
    });

    it('warns and does nothing when no column can hide or move', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await setUp((h) =>
        h.columns.set([
          { id: 'name', header: 'Name', field: 'name' },
          { id: 'city', header: 'City', field: 'city' },
        ]),
      );

      host.api!.openColumnChooser();
      await settle();

      expect(dialog()).toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('openColumnChooser'));
      warn.mockRestore();
    });

    it('confirms resize mode before it opens', async () => {
      await setUp();
      headerCell('Age').focus();
      await userEvent.keyboard('{Control>}{Enter}{/Control}');
      await settle();
      expect(grid.querySelector('.header')!.classList).toContain('resize-mode');
      await userEvent.keyboard('{ArrowRight}');
      await settle();

      host.api!.openColumnChooser();
      await settle();

      expect(grid.querySelector('.header')!.classList).not.toContain('resize-mode');
      expect(Object.keys(host.widths())).toEqual(['age']);
      expect(dialog()!.open).toBe(true);
    });
  });

  describe('D13: moves', () => {
    it('moves a column one place and announces its position', async () => {
      await setUp((h) => h.reorder.set(true));

      host.api!.openColumnChooser();
      await settle();
      await userEvent.click(grid.querySelector<HTMLElement>('[data-row="id"] [data-move="up"]')!);
      await settle();

      expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
      expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
      expect(chooserAnnouncement()).toBe(T.chooserPosition('Id', 2, 4));
    });
  });

  describe('CUJ 8: Reset columns', () => {
    it('clears order and visibility in one step, keeps widths, announces once', async () => {
      await setUp((h) => {
        h.reorder.set(true);
        h.order.set(['city', 'name', 'age', 'id']);
        h.visibility.set({ id: false });
        h.widths.set({ name: 12 });
      });

      host.api!.openColumnChooser();
      await settle();
      host.writes.length = 0;
      await userEvent.click(chooserButton(T.chooserReset));
      await settle();

      expect(host.order()).toEqual([]);
      expect(host.visibility()).toEqual({});
      expect(host.widths()).toEqual({ name: 12 });
      expect(host.writes.sort()).toEqual(['order', 'visibility']);
      expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
      expect(chooserAnnouncement()).toBe(T.columnsReset);
      expect(chooserButton(T.chooserReset).getAttribute('aria-disabled')).toBe('true');
    });
  });
});
