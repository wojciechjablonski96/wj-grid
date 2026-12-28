import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridFilters,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  gridElement,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { WJ_GRID_IT } from '../core/i18n/wj-grid-texts';
import { mouseDown, release } from './testing/mouse';

/* Undo, redo and Delete (#281). Ada is row 2. */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly hours: number | null;
  readonly note: string;
}

const HOURS = 1;
const NOTE = 2;

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <wj-grid
      ariaLabel="Shifts"
      [cellSelection]="marks()"
      [showFilterRow]="hasFilters()"
      [filters]="filters()"
      [pinnedBottomRows]="pinned()"
      [undo]="isOn()"
      [cardBelow]="cards() ? 200 : undefined"
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [(sort)]="sort"
      (cellsChange)="onChange($event)"
      (apiReady)="api = $event"
    />
  `,
})
class UndoHost {
  api!: WjGridApi<Shift>;
  readonly isOn = signal(true);
  readonly marks = signal(true);
  readonly hasFilters = signal(false);
  readonly filters = signal<WjGridFilters>({});
  readonly pinned = signal<readonly Shift[]>([]);
  readonly cards = signal(false);
  readonly isLocked = signal(false);
  readonly isRequired = signal(false);
  readonly isNoteHidden = signal(false);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly rows = signal<readonly Shift[]>(
    ['Ada', 'Bob', 'Cleo', 'Dan'].map((name, id) => ({ id, name, hours: 8, note: 'x' })),
  );
  /** The app writes at once, or a test does it later. */
  writes = true;
  readonly events: WjGridCellsChange<Shift>[] = [];
  readonly rowId = (row: Shift): number => row.id;
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, width: 8 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      sortable: true,
      width: 8,
      editable: !this.isLocked(),
      validate: (hours, row) =>
        this.isRequired() && hours === null && row.id === 0 ? 'Required' : null,
    },
    {
      id: 'note',
      header: 'Note',
      field: 'note',
      width: 8,
      hideable: true,
      visible: !this.isNoteHidden(),
      editable: true,
    },
  ]);

  onChange(event: WjGridCellsChange<Shift>): void {
    this.events.push(event);
    if (this.writes) {
      this.write(event);
    }
  }

  write({ changes }: WjGridCellsChange<Shift>): void {
    for (const { row, columnId, value } of changes) {
      this.set(row.id, { [columnId]: value });
    }
  }

  set(id: number, values: Partial<Shift>): void {
    this.rows.update((rows) => rows.map((row) => (row.id === id ? { ...row, ...values } : row)));
  }

  hours(): readonly (number | null)[] {
    return this.rows().map((row) => row.hours);
  }
}

let fixture: ComponentFixture<UndoHost>;
let host: UndoHost;

async function setUp(configure: (h: UndoHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(UndoHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

const undo = (): Promise<void> => press('{Control>}z{/Control}');
const redo = (): Promise<void> => press('{Control>}y{/Control}');

async function type(row: number, keys: string): Promise<void> {
  await on(row, HOURS);
  await press(`${keys}{Enter}`);
}

describe('undo and redo (#281, D2)', () => {
  it('take back edits one by one, and do them again', async () => {
    await setUp();
    await type(2, '9');
    await type(3, '7');
    expect(host.events[1].changes[0].previous).toBe(8);
    await undo();
    expect(host.hours()).toEqual([9, 8, 8, 8]);
    expect(active()).toBe(cell(3, HOURS));
    expect(announcement()).toBe('Undone, 1 cell');
    await undo();
    expect(host.hours()).toEqual([8, 8, 8, 8]);
    expect(host.events.at(-1)).toMatchObject({
      source: 'undo',
      changes: [{ value: 8, previous: 9 }],
    });
    await redo();
    await press('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(host.hours()).toEqual([9, 7, 8, 8]);
    expect(host.events.at(-1)?.source).toBe('redo');
    expect(announcement()).toBe('Redone, 1 cell');
    await redo();
    expect(announcement()).toBe('Nothing to redo');
  });

  it('take back a fill and a Delete as one step', async () => {
    await setUp((h) => h.set(0, { hours: 5 }));
    await on(2, HOURS);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    expect(host.hours()).toEqual([5, 5, 5, 8]);
    await press('{Delete}');
    expect(announcement()).toBe('3 cells emptied');
    expect(host.hours()).toEqual([null, null, null, 8]);
    await undo();
    await undo();
    expect(host.hours()).toEqual([5, 8, 8, 8]);
    expect(announcement()).toBe('Undone, 2 cells');
  });

  it('leave a cell that someone else wrote since', async () => {
    await setUp((h) => h.set(0, { hours: 5 }));
    await on(2, HOURS);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    host.set(1, { hours: 1 });
    await settle();
    await undo();
    expect(host.hours()).toEqual([5, 1, 8, 8]);
    expect(announcement()).toBe('Undone, 1 cell, 1 not');
    await redo();
    expect(host.hours()).toEqual([5, 1, 5, 8]);
  });

  it('drop a step of which nothing can be written, and go on to the one before', async () => {
    await setUp();
    await type(2, '9');
    await type(3, '7');
    host.rows.update((rows) => rows.filter((row) => row.id !== 1));
    await settle();
    await undo();
    expect(announcement()).toBe('Nothing undone');
    expect(host.events).toHaveLength(2);
    await undo();
    expect(host.hours()).toEqual([8, 8, 8]);
    await undo();
    expect(announcement()).toBe('Nothing to undo');
  });

  it('do not bring back what the app threw away', async () => {
    await setUp();
    await type(2, '9');
    await type(2, '10');
    host.set(0, { hours: 8 });
    await settle();
    await undo();
    await undo();
    expect(host.events).toHaveLength(2);
    expect(host.hours()[0]).toBe(8);
  });

  it('count a value the app has not written yet as the one of the cell', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    await undo();
    const changes = [{ value: 8, previous: 9 }];
    expect(host.events.at(-1)).toMatchObject({ source: 'undo', changes });
  });

  it('leave what overtook a slow write', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    host.set(0, { hours: 3 });
    await settle();
    await undo();
    expect(host.events).toHaveLength(1);
    expect(announcement()).toBe('Nothing undone');
  });
});

describe('where undo and redo work (#281, D2)', () => {
  it('find rows that a sort moved, and cells of a hidden column', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'hours', direction: 'asc' }]));
    await type(2, '9');
    expect(cell(5, 0).textContent).toContain('Ada');
    await undo();
    expect(host.hours()).toEqual([8, 8, 8, 8]);
    await on(2, NOTE);
    await press('y{Enter}');
    host.isNoteHidden.set(true);
    await settle();
    await undo();
    expect(host.rows()[0].note).toBe('x');
  });

  it('take back a paste, which is one step', async () => {
    await setUp();
    await on(2, HOURS);
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '1\n2');
    const init = { clipboardData, bubbles: true, cancelable: true };
    active().dispatchEvent(new ClipboardEvent('paste', init));
    await settle();
    expect(host.events[0].changes.map(({ previous }) => previous)).toEqual([8, 8]);
    expect(host.hours()).toEqual([1, 2, 8, 8]);
    await undo();
    expect(host.hours()).toEqual([8, 8, 8, 8]);
    await redo();
    expect(host.hours()).toEqual([1, 2, 8, 8]);
  });

  it('write a row that is filtered out', async () => {
    await setUp();
    await type(2, '9');
    host.filters.set({ name: { conditions: [{ operator: 'equals', value: 'Bob' }] } });
    await settle();
    await undo();
    expect(host.hours()[0]).toBe(8);
  });

  it('forget what was undone after a new change, and all after one without `undo`', async () => {
    await setUp();
    await type(2, '9');
    await undo();
    await type(2, '7');
    await redo();
    expect(announcement()).toBe('Nothing to redo');
    host.isOn.set(false);
    await settle();
    await type(3, '6');
    host.isOn.set(true);
    await settle();
    expect(host.api.canUndo()).toBe(false);
  });

  it('go on while the key is held, with Cmd too', async () => {
    await setUp();
    await type(2, '9');
    await type(3, '7');
    const hold = (init: KeyboardEventInit): void => {
      active().dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, metaKey: true, ...init }),
      );
    };
    // No render in between.
    hold({ key: 'z' });
    hold({ key: 'z', repeat: true });
    await settle();
    expect(host.hours()).toEqual([8, 8, 8, 8]);
    hold({ key: 'Z', shiftKey: true });
    hold({ key: 'y' });
    await settle();
    expect(host.hours()).toEqual([9, 7, 8, 8]);
  });

  it('work from a header, a pinned cell and a range', async () => {
    await setUp((h) => h.pinned.set([{ id: 9, name: 'All', hours: 32, note: '' }]));
    for (const row of [1, 6]) {
      await type(2, '9');
      cell(row, HOURS).focus();
      await settle();
      await undo();
      expect(host.hours()[0]).toBe(8);
      expect(active()).toBe(cell(2, HOURS));
    }
    await type(2, '9');
    await press('{Shift>}{ArrowDown}{/Shift}');
    await undo();
    expect(host.hours()[0]).toBe(8);
  });

  it('are left to a filter field, and not done by the app while a cell is edited', async () => {
    await setUp((h) => h.hasFilters.set(true));
    await type(3, '9');
    gridElement().querySelector<HTMLInputElement>('[data-wj-grid-filter] input')!.focus();
    await undo();
    expect(host.events).toHaveLength(1);
    await on(3, HOURS);
    await press('{F2}');
    host.api.undo();
    expect(host.events).toHaveLength(1);
  });

  it('leave a column that may no longer be changed', async () => {
    await setUp();
    await type(2, '9');
    host.isLocked.set(true);
    await settle();
    await undo();
    expect(host.hours()[0]).toBe(9);
  });

  it('are not for the grid while a field is open, nor without `undo`', async () => {
    await setUp();
    await type(2, '9');
    await press('{F2}');
    await undo();
    expect(host.events).toHaveLength(1);
    await press('{Escape}');
    host.isOn.set(false);
    await settle();
    await undo();
    expect(host.events).toHaveLength(1);
    expect(host.api.canUndo()).toBe(false);
  });

  it('work from buttons, which keep focus, and in cards; `clearHistory` forgets', async () => {
    await setUp();
    await type(2, '9');
    const outside = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')!;
    outside.focus();
    host.cards.set(true);
    await settle();
    expect([host.api.canUndo(), host.api.canRedo()]).toEqual([true, false]);
    host.api.undo();
    await settle();
    expect(host.hours()[0]).toBe(8);
    expect(document.activeElement).toBe(outside);
    expect([host.api.canUndo(), host.api.canRedo()]).toEqual([false, true]);
    host.api.clearHistory();
    host.api.redo();
    expect(host.api.canRedo()).toBe(false);
    expect(host.hours()[0]).toBe(8);
  });
});

describe('Delete (#281, D3)', () => {
  it('empties the active cell by its type, and Backspace too', async () => {
    await setUp();
    await on(2, HOURS);
    await press('{Delete}');
    expect(host.events[0]).toMatchObject({
      source: 'clear',
      changes: [{ columnId: 'hours', value: null, previous: 8 }],
    });
    await on(2, NOTE);
    await press('{Backspace}');
    expect(host.rows()[0].note).toBe('');
    await press('{Backspace}');
    expect(announcement()).toBe('Nothing to empty');
    expect(host.events).toHaveLength(2);
  });

  it('counts what `validate` refuses, once while the key is held', async () => {
    await setUp((h) => h.isRequired.set(true));
    await on(2, HOURS);
    await press('{Shift>}{ArrowDown}{/Shift}');
    const init = { key: 'Delete', bubbles: true, cancelable: true };
    active().dispatchEvent(new KeyboardEvent('keydown', init));
    active().dispatchEvent(new KeyboardEvent('keydown', { ...init, repeat: true }));
    await settle();
    expect(announcement()).toBe('1 cell emptied, 1 not');
    expect(host.events).toHaveLength(1);
  });

  it.each([
    ['without `cellSelection`', () => host.marks.set(false), 2],
    ['in cards', () => host.cards.set(true), 2],
    ['on a header', () => undefined, 1],
    ['on a pinned row', () => undefined, 6],
  ])('does nothing %s', async (_where, configure, row) => {
    await setUp((h) => h.pinned.set([{ id: 9, name: 'All', hours: 32, note: '' }]));
    cell(row, HOURS).focus();
    configure();
    await settle();
    await press('{Delete}');
    expect(host.events).toEqual([]);
  });

  it('has its texts in Italian', () => {
    const { cellsEmptied, cellsUndone, cellsRedone } = WJ_GRID_IT.texts;
    expect(cellsEmptied(1, 2)).toBe('1 cella svuotata, 2 no');
    expect([cellsEmptied(0, 0), cellsEmptied(0, 1)]).toEqual([
      'Niente da svuotare',
      'Nessuna cella svuotata',
    ]);
    expect([cellsUndone(3, 0), cellsUndone(0, 1)]).toEqual([
      'Annullato, 3 celle',
      'Niente annullato',
    ]);
    expect([cellsRedone(1, 1), cellsRedone(0, 1)]).toEqual([
      'Ripetuto, 1 cella, 1 no',
      'Niente ripetuto',
    ]);
  });

  it('is left to the page on cells that cannot be changed', async () => {
    await setUp();
    await on(2, 0);
    const event = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true });
    active().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(gridElement().isConnected).toBe(true);
  });
});
