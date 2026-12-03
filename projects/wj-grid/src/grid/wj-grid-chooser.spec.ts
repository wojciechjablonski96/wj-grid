import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridColumnGroup,
} from '@wojciechjablonski/grid';
import { userEvent } from 'vitest/browser';
import {
  settle,
  headers,
  headerCell,
  active,
  glyph,
  findItem,
  item,
  chooserButton,
  chooserAnnouncement,
  announcement,
  gridElement,
  inResizeMode,
  description,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * Hide column, Columns… and the column chooser in the grid, in a real browser. The
 * chooser on its own is in column-chooser/wj-grid-column-chooser.spec.ts.
 */

const T = WJ_GRID_EN.texts;

@Component({
  imports: [WjGrid],
  template: `
    <button id="open" type="button" (click)="api?.openColumnChooser()">Columns</button>
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width]="width()"
      [columns]="columns()"
      [columnGroups]="columnGroups()"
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
  readonly columnGroups = signal<readonly WjGridColumnGroup[]>([]);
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

let fixture: ComponentFixture<ChooserHost>;
let host: ChooserHost;
let grid: HTMLElement;

async function setUp(configure: (h: ChooserHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ChooserHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

function dialog(): HTMLDialogElement | null {
  return grid.querySelector('dialog');
}

function box(id: string): HTMLInputElement {
  return grid.querySelector<HTMLInputElement>(`[data-row="${id}"] input`)!;
}

async function choose(header: string, label: string): Promise<void> {
  await userEvent.click(glyph(header)!);
  await settle();
  await userEvent.click(item(label));
  await settle();
}

describe('WjGrid column chooser', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  describe('which headers have a menu', () => {
    it('gives a menu to hideable columns and to the always-shown one', async () => {
      await setUp();

      expect(glyph('Name')).not.toBeNull();
      expect(glyph('Id')).not.toBeNull();
      expect(findItem(T.menuHide)).toBeUndefined();
      await userEvent.click(glyph('Name')!);
      await settle();
      // Name cannot hide: it only opens the chooser.
      expect(findItem(T.menuHide)).toBeUndefined();
      expect(findItem(T.menuColumns)).toBeDefined();
    });

    it('gives no Columns… and no menu to plain columns when nothing can change', async () => {
      await setUp((host) =>
        host.columns.set([
          { id: 'name', header: 'Name', field: 'name' },
          { id: 'city', header: 'City', field: 'city' },
        ]),
      );

      expect(glyph('Name')).toBeNull();
      expect(glyph('City')).toBeNull();
    });

    it('makes the header tall enough for a finger with only a hideable column', async () => {
      await setUp((host) =>
        host.columns.set([
          { id: 'name', header: 'Name', field: 'name' },
          { id: 'city', header: 'City', field: 'city', hideable: true },
        ]),
      );
      const row = grid.querySelector<HTMLElement>('[aria-rowindex="1"]')!;

      expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    });
  });

  describe('Hide column, then Columns… to show it again', () => {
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
      await setUp((host) => host.visibility.set({ id: false }));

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
      await setUp((host) => host.visibility.set({ id: false, city: false }));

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

  describe('the chooser from the app, on a narrow screen', () => {
    it('says when hideBelow hides a column, writes the choice, returns focus to the button', async () => {
      await setUp((host) => host.width.set('22.5rem'));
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

  describe('the API', () => {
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
      await setUp((host) =>
        host.columns.set([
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
      expect(inResizeMode()).toBe(true);
      await userEvent.keyboard('{ArrowRight}');
      await settle();

      host.api!.openColumnChooser();
      await settle();

      expect(inResizeMode()).toBe(false);
      expect(Object.keys(host.widths())).toEqual(['age']);
      expect(dialog()!.open).toBe(true);
    });
  });

  describe('moves', () => {
    it('moves a column one place and announces its position', async () => {
      await setUp((host) => host.reorder.set(true));

      host.api!.openColumnChooser();
      await settle();
      await userEvent.click(grid.querySelector<HTMLElement>('[data-row="id"] [data-move="up"]')!);
      await settle();

      expect(host.order()).toEqual(['name', 'id', 'age', 'city']);
      expect(headers()).toEqual(['Name', 'Id', 'Age', 'City']);
      expect(chooserAnnouncement()).toBe(T.chooserPosition('Id', 2, 4));
    });
  });

  describe('Reset columns', () => {
    it('clears order and visibility in one step, keeps widths, announces once', async () => {
      await setUp((host) => {
        host.reorder.set(true);
        host.order.set(['city', 'name', 'age', 'id']);
        host.visibility.set({ id: false });
        host.widths.set({ name: 12 });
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

/*
 * Characterization of the chooser: what the code does today, each `preventDefault()`
 * included, so a change to the classes behind the grid cannot change it unnoticed.
 */
describe('WjGrid column chooser, characterization', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  function pointer(target: Element, type: string, clientX: number): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
        clientX,
      }),
    );
  }

  function handle(name: string): HTMLElement {
    return headerCell(name).querySelector<HTMLElement>('.resize-handle')!;
  }

  it('opened during a resize press that has not dragged: no resize mode, no width, no sort', async () => {
    await setUp();
    const target = handle('Age');
    const x = headerCell('Age').getBoundingClientRect().right - 2;
    pointer(target, 'pointerdown', x);

    host.api!.openColumnChooser();
    await settle();
    pointer(target, 'pointerup', x);
    await settle();

    expect(dialog()!.open).toBe(true);
    expect(inResizeMode()).toBe(false);
    expect(host.widths()).toEqual({});
    expect(host.writes).toEqual([]);
    expect(headerCell('Age').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('opened during a resize drag: keeps the width at the pointer', async () => {
    await setUp();
    const target = handle('Age');
    const rect = headerCell('Age').getBoundingClientRect();
    const from = rect.right - 2;
    pointer(target, 'pointerdown', from);
    pointer(target, 'pointermove', from + 8);
    pointer(target, 'pointermove', rect.left + 15 * 16);
    await settle();
    // The width at the pointer, from where the header's leading edge is now.
    const atPointer = (rect.left + 15 * 16 - headerCell('Age').getBoundingClientRect().left) / 16;

    host.api!.openColumnChooser();
    await settle();
    pointer(target, 'pointerup', rect.left + 20 * 16);
    await settle();

    expect(dialog()!.open).toBe(true);
    // Within a pixel of the width at the pointer when the chooser opened, far from the release.
    expect(host.widths()['age']).toBeCloseTo(atPointer, 1);
    expect(host.writes).toEqual(['widths']);
  });

  it('opened during a column press below the threshold: no move, no sort', async () => {
    await setUp((host) => host.reorder.set(true));
    const cell = headerCell('Age');
    const x = cell.getBoundingClientRect().left + 20;
    pointer(cell, 'pointerdown', x);

    host.api!.openColumnChooser();
    await settle();
    pointer(cell, 'pointerup', x);
    await settle();

    expect(dialog()!.open).toBe(true);
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);
    expect(headerCell('Age').getAttribute('aria-sort')).not.toBe('ascending');
  });

  it('Reset columns writes only the models that are not empty', async () => {
    await setUp((host) => {
      host.reorder.set(true);
      host.order.set(['city', 'name', 'age', 'id']);
    });

    host.api!.openColumnChooser();
    await settle();
    host.writes.length = 0;
    await userEvent.click(chooserButton(T.chooserReset));
    await settle();

    expect(host.order()).toEqual([]);
    expect(host.writes).toEqual(['order']);
  });

  it('gives focus to the active cell when the element that opened it is gone', async () => {
    await setUp();
    await userEvent.click(grid.querySelector<HTMLElement>('[role=gridcell][data-row="2"]')!);
    const open = fixture.nativeElement.querySelector('#open') as HTMLButtonElement;
    await userEvent.click(open);
    await settle();
    expect(dialog()!.open).toBe(true);

    open.remove();
    dialog()!.close();
    await settle();

    expect(active()).toBe(grid.querySelector('[role=gridcell][data-row="2"]'));
  });

  it('lets a key other than Escape on the chooser go on to the app', async () => {
    await setUp();
    host.api!.openColumnChooser();
    await settle();
    const seen: string[] = [];
    const listen = (event: KeyboardEvent): number => seen.push(event.key);
    document.addEventListener('keydown', listen);

    dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.removeEventListener('keydown', listen);

    expect(seen).toEqual(['a']);
  });
});

describe('WjGrid column chooser: moves with a kept group (#447)', () => {
  afterEach(() => {
    if (dialog()?.open) {
      dialog()!.close();
    }
  });

  /** Age and Id in the kept group Contact, moves on, the chooser open. */
  async function openWithContact(): Promise<void> {
    await setUp((host) => {
      host.reorder.set(true);
      host.columns.update((columns) =>
        columns.map((column) =>
          column.id === 'age' || column.id === 'id'
            ? { ...column, columnGroup: 'contact' }
            : column,
        ),
      );
      host.columnGroups.set([{ id: 'contact', header: 'Contact', keepTogether: true }]);
    });
    host.api!.openColumnChooser();
    await settle();
  }

  function moveButton(id: string, direction: 'up' | 'down'): HTMLElement {
    return grid.querySelector<HTMLElement>(`[data-row="${id}"] [data-move="${direction}"]`)!;
  }

  it('Move down on the column before a kept group lands after the group', async () => {
    await openWithContact();

    await userEvent.click(moveButton('name', 'down'));
    await settle();

    expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Name', 3, 4));
  });

  it("Move down on a group's last member is disabled and says why", async () => {
    await openWithContact();
    const down = moveButton('id', 'down');

    expect(down.getAttribute('aria-disabled')).toBe('true');
    expect(description(down)).toBe(T.keptInGroup('Contact'));
    expect(moveButton('id', 'up').getAttribute('aria-disabled')).toBeNull();
  });
});
