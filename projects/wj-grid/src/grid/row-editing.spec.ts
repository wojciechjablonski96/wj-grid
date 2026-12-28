import { Component, computed, signal, type TemplateRef, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridEditorContext,
  type WjGridFilters,
  type WjGridRowEditEnd,
  type WjGridSortKey,
  wjGridDraft,
} from '@wojciechjablonski/grid-angular';
import { active, cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* A draft of the rows, its marks, and the end of a row (#281, D4 to D6). Ada is row 2. */

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly hours: number;
  readonly role: string;
}

const HOURS = 1;
const ROLE = 2;

@Component({
  imports: [WjGrid],
  template: `
    <button id="outside" type="button">Outside</button>
    <ng-template #own let-value let-change="change" let-cancel="cancel">
      <input class="own" [value]="value" (input)="keep(change, cancel)" />
    </ng-template>
    <wj-grid
      ariaLabel="Shifts"
      cellSelection
      undo
      [cellMenu]="true"
      [rowEditing]="isOn()"
      [cardBelow]="cards() ? 200 : undefined"
      [dir]="dir()"
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="draft.rows()"
      [rowId]="rowId"
      [isCellChanged]="draft.isChanged"
      [filters]="filters()"
      [(sort)]="sort"
      (cellsChange)="draft.write($event)"
      (rowEditEnd)="onEnd($event)"
      (apiReady)="api = $event"
    />
  `,
})
class RowsHost {
  readonly grid = viewChild.required(WjGrid);
  private readonly own = viewChild.required<TemplateRef<WjGridEditorContext<Shift>>>('own');
  api!: WjGridApi<Shift>;
  readonly isOn = signal(true);
  readonly cards = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly filters = signal<WjGridFilters>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly app = signal<readonly Shift[]>(
    ['Ada', 'Bob', 'Cleo', 'Dan'].map((name, id) => ({ id, name, hours: 8, role: 'nurse' })),
  );
  readonly rowId = (row: Shift): number => row.id;
  readonly draft = wjGridDraft<Shift>({ rows: this.app, rowId: this.rowId });
  readonly ends: WjGridRowEditEnd<Shift>[] = [];
  /** Keys that the grid left to the page. */
  escapes = 0;
  change: (value: unknown) => void = () => undefined;
  cancel: () => void = () => undefined;
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, width: 8 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      width: 8,
      sortable: true,
      editable: true,
    },
    { id: 'role', header: 'Role', field: 'role', width: 8, editable: true, editor: this.own() },
  ]);

  keep(change: (value: unknown) => void, cancel: () => void): void {
    this.change = change;
    this.cancel = cancel;
  }

  onEnd(end: WjGridRowEditEnd<Shift>): void {
    this.ends.push(end);
    if (!end.isKept) {
      this.draft.discard(end.row.id);
    }
  }

  /** "name hours", with "!" for a row that was given up. */
  ended(): readonly string[] {
    return this.ends.map(({ row, isKept }) => `${row.name} ${row.hours}${isKept ? '' : '!'}`);
  }
}

let fixture: ComponentFixture<RowsHost>;
let host: RowsHost;

async function setUp(configure: (h: RowsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(RowsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  // As a dialog around the grid, which does not look at `defaultPrevented`.
  fixture.nativeElement.addEventListener('keydown', () => (host.escapes += 1));
  configure(host);
  await settle();
}

async function on(row: number, column: number): Promise<void> {
  mouseDown(cell(row, column));
  await release();
}

async function type(row: number, keys: string): Promise<void> {
  await on(row, HOURS);
  await press(`${keys}{Enter}`);
}

async function focusOutside(): Promise<void> {
  (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('#outside')!.focus();
  await settle();
}

function marks(): number {
  return gridElement().querySelectorAll('.cell-changed').length;
}

describe('the mark of a changed cell (#281, D5)', () => {
  it('is an image named "Changed", at the start, and goes when the app saves', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await type(2, '9');
    const mark = cell(2, HOURS).querySelector('.cell-changed')!;
    expect([mark.getAttribute('role'), mark.getAttribute('aria-label')]).toEqual([
      'img',
      'Changed',
    ]);
    const at = cell(2, HOURS).getBoundingClientRect();
    expect(mark.getBoundingClientRect().right).toBeCloseTo(at.right, 0);
    expect(cell(2, HOURS).textContent?.trim()).toBe('9');
    expect(marks()).toBe(1);
    host.app.set(host.draft.rows());
    await settle();
    expect(marks()).toBe(0);
  });

  it('is a word in the default card', async () => {
    await setUp();
    await type(2, '9');
    host.cards.set(true);
    await settle();
    await nextFrame();
    await settle();
    expect(gridElement().querySelector('.card-changed')?.textContent).toBe('Changed');
  });
});

describe('`rowEditEnd` (#281, D6)', () => {
  it('comes once, with the last value, when another row becomes active', async () => {
    await setUp();
    await type(2, '9');
    await press('{ArrowLeft}{ArrowRight}');
    expect(host.ends).toEqual([]);
    await press('{ArrowDown}');
    expect(host.ended()).toEqual(['Ada 9']);
    await press('{ArrowUp}{ArrowDown}');
    expect(host.ends).toHaveLength(1);
  });

  it('has what was typed right before a click on another row', async () => {
    await setUp();
    await on(2, HOURS);
    await press('9');
    await on(3, HOURS);
    expect(host.ended()).toEqual(['Ada 9']);
  });

  it('comes when focus leaves the grid, not for a menu of the grid', async () => {
    await setUp();
    await type(2, '9');
    await press('{Shift>}{F10}{/Shift}');
    expect(active().getAttribute('role')).toBe('menuitem');
    expect(host.ends).toEqual([]);
    await press('{Escape}');
    expect(active()).toBe(cell(2, HOURS));
    window.dispatchEvent(new Event('blur'));
    await settle();
    expect(host.ends).toEqual([]);
    await focusOutside();
    expect(host.ended()).toEqual(['Ada 9']);
  });

  it('comes with typed text when focus leaves the field for the page', async () => {
    await setUp();
    await on(2, HOURS);
    await press('9');
    await focusOutside();
    expect(host.ended()).toEqual(['Ada 9']);
  });

  it('stays quiet when a sort moves the row', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'hours', direction: 'asc' }]));
    await type(2, '9');
    expect(active()).toBe(cell(5, HOURS));
    expect(host.ends).toEqual([]);
  });

  it('gives the row up with Escape, after the range, and the key goes no further', async () => {
    await setUp();
    await type(2, '9');
    await press('{Shift>}{ArrowRight}{/Shift}{Escape}');
    expect(host.ends).toEqual([]);
    host.escapes = 0;
    await press('{Escape}');
    expect(host.ended()).toEqual(['Ada 9!']);
    expect(host.escapes).toBe(0);
    expect(cell(2, HOURS).textContent?.trim()).toBe('8');
    await press('{Escape}');
    expect(host.escapes).toBe(1);
    await press('{ArrowDown}{Control>}z{/Control}');
    expect(host.ends).toHaveLength(1);
    expect(host.draft.count()).toBe(0);
  });

  it('gives nothing up while Escape is held after it closed a field', async () => {
    await setUp();
    await type(2, '9');
    await press('{F2}');
    const escape = { key: 'Escape', bubbles: true, cancelable: true };
    active().dispatchEvent(new KeyboardEvent('keydown', escape));
    active().dispatchEvent(new KeyboardEvent('keydown', { ...escape, repeat: true }));
    await settle();
    expect(host.ends).toEqual([]);
    expect(host.draft.count()).toBe(1);
  });

  it('comes in cards, and for Escape there', async () => {
    await setUp((h) => h.cards.set(true));
    const cards = gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-card]');
    const change = async (index: number): Promise<void> => {
      cards[index].focus();
      await settle();
      const row = host.draft.rows()[index];
      const changes = [{ row, columnId: 'hours', value: 9, previous: 8 }];
      (host.grid() as unknown as { changeCells(change: unknown): void }).changeCells({
        source: 'edit',
        changes,
      });
      await settle();
    };
    await change(0);
    await press('{ArrowDown}');
    expect(host.ended()).toEqual(['Ada 9']);
    await change(1);
    await press('{Escape}');
    expect(host.ended()).toEqual(['Ada 9', 'Bob 9!']);
  });

  it('comes when the header becomes active, and when Tab leaves the grid', async () => {
    await setUp();
    await type(2, '9');
    await press('{ArrowUp}');
    expect(host.ended()).toEqual(['Ada 9']);
    await type(2, '7');
    await press('{Shift>}{Tab}{/Shift}');
    expect(gridElement().contains(document.activeElement)).toBe(false);
    expect(host.ended()).toEqual(['Ada 9', 'Ada 7']);
  });

  it('waits for a row that is away while the app reads its rows again', async () => {
    await setUp();
    await type(2, '9');
    const rows = host.app();
    host.app.set([]);
    await settle();
    expect(host.ends).toEqual([]);
    host.app.set(rows);
    await settle();
    expect(host.ended()).toEqual(['Ada 9']);
  });

  it('comes for a row that a filter takes away', async () => {
    await setUp();
    await type(2, '9');
    host.filters.set({ name: { conditions: [{ operator: 'equals', value: 'Bob' }] } });
    await settle();
    expect(host.ended()).toEqual(['Ada 9']);
  });

  it('forgets the rows when it is switched off', async () => {
    await setUp();
    await type(2, '9');
    host.isOn.set(false);
    await settle();
    host.escapes = 0;
    await press('{Escape}');
    expect(host.escapes).toBe(1);
    host.isOn.set(true);
    await settle();
    await press('{ArrowDown}');
    expect(host.ends).toEqual([]);
  });

  it('does not bring back an edit before a discard with undo', async () => {
    await setUp();
    await type(2, '9');
    await type(2, '10');
    await press('{Escape}{Control>}z{/Control}{Control>}z{/Control}');
    expect(cell(2, HOURS).textContent?.trim()).toBe('8');
    expect(host.draft.count()).toBe(0);
  });

  it('comes for each row of one action when the user leaves them all', async () => {
    await setUp((h) => h.app.update(([first, ...rest]) => [{ ...first, hours: 5 }, ...rest]));
    await on(2, HOURS);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}{Control>}d{/Control}');
    await on(3, HOURS);
    await on(4, HOURS);
    expect(host.ends).toEqual([]);
    await press('{Escape}');
    expect(host.ended()).toEqual(['Cleo 5!']);
    await on(5, HOURS);
    expect(host.ended()).toEqual(['Cleo 5!', 'Bob 5']);
  });

  it('comes for an undo too, at once when focus is outside', async () => {
    await setUp();
    await type(2, '9');
    await focusOutside();
    host.api.undo();
    await settle();
    expect(host.ended()).toEqual(['Ada 9', 'Ada 8']);
  });

  it("waits for the app's control while its panel has focus", async () => {
    await setUp();
    await on(2, ROLE);
    await press('{F2}x');
    host.change('doctor');
    await focusOutside();
    host.change('porter');
    await settle();
    expect(host.draft.rows()[0].role).toBe('porter');
    expect(host.ends).toEqual([]);
    host.cancel();
    await settle();
    await focusOutside();
    expect(host.ends).toHaveLength(1);
  });

  it('does not come for a row that is gone, nor without `rowEditing`', async () => {
    await setUp();
    await type(2, '9');
    host.app.update((rows) => rows.slice(1));
    await settle();
    await focusOutside();
    expect(host.ends).toEqual([]);
    host.isOn.set(false);
    await settle();
    await type(2, '9');
    host.escapes = 0;
    await press('{Escape}');
    expect(host.escapes).toBe(1);
    await focusOutside();
    expect(host.ends).toEqual([]);
  });
});
