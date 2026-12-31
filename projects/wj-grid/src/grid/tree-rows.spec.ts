import { Component, type TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCellContext,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridCombinedFilter,
  type WjGridFilters,
  WjGridPaginator,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import {
  findItem,
  focusHeader,
  active,
  cell,
  findCell,
  gridElement,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/* Rows in a tree (#286), on a real grid. */

interface Unit {
  readonly id: number;
  readonly name: string;
  readonly parentId?: number | null;
  readonly beds: number;
}

const unit = (id: number, name: string, parentId: number | null, beds: number): Unit => ({
  id,
  name,
  parentId,
  beds,
});

/** Hospital > (Surgery > (Ward 1, Ward 2), Medicine), Clinic > Ward 3. */
const UNITS: readonly Unit[] = [
  unit(3, 'Ward 2', 2, 20),
  unit(1, 'Hospital', null, 5),
  unit(2, 'Surgery', 1, 9),
  unit(4, 'Ward 1', 2, 30),
  unit(5, 'Medicine', 1, 1),
  unit(6, 'Clinic', null, 2),
  unit(7, 'Ward 3', 6, 7),
];

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <wj-grid
      #grid
      ariaLabel="Units"
      [cardBelow]="cards() ? 100 : undefined"
      [cellSelection]="marks()"
      [columns]="columns()"
      [dir]="dir()"
      [groupBy]="groupBy()"
      [parentId]="isTree() ? parentOf : undefined"
      [rowFilter]="rowFilter()"
      [rowId]="rowId"
      [rowSelection]="selects() ? 'multiple' : undefined"
      [rowsOpenByDefault]="rowsOpenByDefault()"
      [rows]="rows()"
      [style.height.rem]="30"
      [style.width.rem]="40"
      [(combinedFilter)]="combinedFilter"
      [(filters)]="filters"
      [(openRows)]="open"
      [(quickFilter)]="quick"
      [(selectedKeys)]="selected"
      (apiReady)="api = $event"
      (cellsChange)="changes.push($event)"
    />
    @if (pageSize(); as size) {
      <wj-grid-paginator [for]="grid" [pageSize]="size" [(pageIndex)]="pageIndex" />
    }
    <ng-template #link let-row="row"
      ><div [style.display]="blocks() ? 'flex' : 'inline'">
        <a href="#unit">{{ row.name }}</a>
      </div></ng-template
    >
  `,
})
class TreeHost {
  readonly rows = signal(UNITS);
  readonly isTree = signal(true);
  readonly rowId = (row: Unit): number => row.id;
  readonly parentOf = (row: Unit): number | null | undefined => row.parentId;
  readonly open = signal<Readonly<Record<string, boolean>>>({ 1: true });
  readonly rowsOpenByDefault = signal(false);
  readonly filters = signal<WjGridFilters>({});
  readonly combinedFilter = signal<WjGridCombinedFilter | null>(null);
  readonly quick = signal('');
  readonly rowFilter = signal<((row: Unit) => boolean) | undefined>(undefined);
  readonly selects = signal(false);
  readonly selected = signal<readonly unknown[]>([]);
  readonly groupBy = signal<readonly string[]>([]);
  readonly cards = signal(false);
  readonly marks = signal(false);
  readonly links = signal(false);
  readonly blocks = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly pageSize = signal(0);
  readonly pageIndex = signal(0);
  readonly changes: WjGridCellsChange<Unit>[] = [];
  api!: WjGridApi<Unit>;
  readonly link = viewChild.required<TemplateRef<WjGridCellContext<Unit>>>('link');
  readonly columns = computed<readonly WjGridColumn<Unit>[]>(() => [
    ...(this.selects() ? [{ id: 'pick', header: '', rowSelector: true, width: 3 } as const] : []),
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      sortable: true,
      editable: true,
      cell: this.links() ? this.link() : undefined,
    },
    {
      id: 'beds',
      header: 'Beds',
      field: 'beds',
      type: 'number',
      sortable: true,
      filterable: true,
      editable: true,
      groupable: true,
    },
  ]);
}

let host: TreeHost;

async function setUp(configure: (h: TreeHost) => void = () => undefined): Promise<void> {
  const fixture: ComponentFixture<TreeHost> = TestBed.createComponent(TreeHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const bodyRows = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row'));

/** The rows shown, each as "level name". */
const outline = (): string[] =>
  bodyRows().map((row) => {
    const label = row.querySelector('.in-group > [id], .card-title')!;
    const name = label.textContent!.replace(/\s+/g, ' ').trim();
    return `${row.getAttribute('aria-level')} ${name}`;
  });

const changedIds = (): number[] =>
  host.changes.flatMap(({ changes }) => changes.map(({ row }) => row.id));

function paste(text: string): void {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  active().dispatchEvent(clipboardEvent('paste', clipboardData));
}

const toggleIn = (row: number): HTMLElement | null =>
  bodyRows()[row].querySelector<HTMLElement>('button.tree-toggle');

const labelOf = (row: number): HTMLElement => bodyRows()[row].querySelector('.in-group')!;

async function goTo(row: number, column = 0): Promise<void> {
  findCell(row + 2, column)!.focus();
  await settle();
}

describe('rows in a tree (#286)', () => {
  it('shows each row under its parent, those of closed rows left out', async () => {
    await setUp();
    expect(outline()).toEqual(['1 Hospital', '2 Surgery', '2 Medicine', '1 Clinic']);
    expect(gridElement().querySelector('[role=treegrid]')).not.toBeNull();
    const place = (row: number): (string | null)[] =>
      ['aria-posinset', 'aria-setsize'].map((name) => bodyRows()[row].getAttribute(name));
    expect([place(1), place(2), place(3)]).toEqual([
      ['1', '2'],
      ['2', '2'],
      ['2', '2'],
    ]);
    expect([0, 1, 2].map((row) => labelOf(row).getAttribute('aria-expanded'))).toEqual([
      'true',
      'false',
      null,
    ]);
  });

  it('is a plain list without `parentId`, the very rows of the app', async () => {
    await setUp((h) => h.isTree.set(false));
    expect(gridElement().querySelector('[role=treegrid]')).toBeNull();
    expect(bodyRows()).toHaveLength(7);
    expect(gridElement().querySelector('.tree-toggle, [aria-level]')).toBeNull();
    host.isTree.set(true);
    await settle();
    expect(outline()).toHaveLength(4);
  });

  it('sorts the rows of each parent by themselves', async () => {
    await setUp((h) => h.rowsOpenByDefault.set(true));
    await userEvent.click(cell(1, 1));
    await settle();
    expect(outline()).toEqual([
      '1 Clinic',
      '2 Ward 3',
      '1 Hospital',
      '2 Medicine',
      '2 Surgery',
      '3 Ward 2',
      '3 Ward 1',
    ]);
  });

  it('opens and closes by its button, which does nothing else', async () => {
    await setUp((h) => {
      h.selects.set(true);
      h.marks.set(true);
    });
    expect(toggleIn(1)!.getAttribute('aria-label')).toBe('Open Surgery');
    await userEvent.click(toggleIn(1)!);
    await settle();
    expect(host.open()).toEqual({ 1: true, 2: true });
    expect(outline().slice(1, 4)).toEqual(['2 Surgery', '3 Ward 2', '3 Ward 1']);
    expect(active()).toBe(labelOf(1));
    expect(document.activeElement).toBe(labelOf(1));
    expect(host.selected()).toEqual([]);
    expect(toggleIn(1)!.getAttribute('aria-label')).toBe('Close Surgery');
    await userEvent.dblClick(toggleIn(1)!);
    await settle();
    expect(gridElement().querySelector('wj-grid-cell-editor')).toBeNull();
    expect(outline()).toHaveLength(6);
  });

  it('opens and closes by Enter and the arrows on its label', async () => {
    await setUp();
    await goTo(1);
    await press('{ArrowRight}');
    expect(outline()).toHaveLength(6);
    expect(liveRegionText()).toContain('Surgery open, 2 rows');
    await press('{ArrowRight}');
    expect(active()).toBe(cell(3, 1));
    await press('{ArrowLeft}');
    await press('{ArrowDown}');
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(3, 0));
    await press('{ArrowLeft}');
    expect(outline()).toHaveLength(4);
    expect(liveRegionText()).toContain('Surgery closed');
    await press('{Enter}');
    expect(outline()).toHaveLength(6);
    expect(gridElement().querySelector('wj-grid-cell-editor')).toBeNull();
    await press('{F2}');
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
  });

  it('leaves Enter and the arrows alone where there is nothing to open', async () => {
    await setUp();
    await goTo(2);
    await press('{ArrowRight}');
    expect(active()).toBe(cell(4, 1));
    await goTo(2);
    await press('{Enter}');
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
  });

  it('mirrors the arrows from right to left', async () => {
    await setUp((h) => h.dir.set('rtl'));
    gridElement().style.direction = 'rtl';
    await goTo(1);
    await press('{ArrowLeft}');
    expect(host.open()).toEqual({ 1: true, 2: true });
    await press('{ArrowRight}');
    expect(host.open()).toEqual({ 1: true, 2: false });
  });

  it('opens a row with a link in its label by Enter, and edits it by F2', async () => {
    await setUp((h) => h.links.set(true));
    await goTo(1, 0);
    await press('{Enter}');
    expect(outline()).toHaveLength(6);
    // An editable cell is edited by F2; the link is reached where it is not.
    await press('{F2}');
    expect(gridElement().querySelector('wj-grid-cell-editor')).not.toBeNull();
  });

  it('takes the focus to the row that closed over it', async () => {
    await setUp((h) => h.rowsOpenByDefault.set(true));
    await goTo(2, 1);
    expect(active().closest('.row')!.textContent).toContain('Ward 2');
    host.open.set({ 1: false });
    await settle();
    expect(active()).toBe(cell(2, 1));
    expect(outline()[0]).toBe('1 Hospital');
  });

  it('becomes a tree and a list again', async () => {
    await setUp();
    await goTo(2, 1);
    host.isTree.set(false);
    await settle();
    expect(active().closest('.row')!.textContent).toContain('Medicine');
    expect(bodyRows()).toHaveLength(7);
    host.isTree.set(true);
    await settle();
    expect(active()).toBe(cell(4, 1));
  });

  it('opens and closes every row by the API', async () => {
    await setUp();
    host.api.openAllRows();
    await settle();
    expect(outline()).toHaveLength(7);
    host.api.closeAllRows();
    await settle();
    expect(outline()).toEqual(['1 Hospital', '1 Clinic']);
  });

  it('follows the app when it adds, moves and removes rows', async () => {
    await setUp((h) => h.rowsOpenByDefault.set(true));
    host.rows.update((rows) =>
      rows
        .map((row) => (row.id === 2 ? { ...row, parentId: 6 } : row))
        .filter(({ id }) => id !== 1),
    );
    await settle();
    // Medicine lost its parent.
    expect(outline()).toEqual([
      '1 Medicine',
      '1 Clinic',
      '2 Surgery',
      '3 Ward 2',
      '3 Ward 1',
      '2 Ward 3',
    ]);
  });

  it('counts the rows shown in its pages, and stays on the page when one opens', async () => {
    await setUp((h) => {
      h.pageSize.set(2);
      h.pageIndex.set(1);
    });
    expect(outline()).toEqual(['2 Medicine', '1 Clinic']);
    await goTo(0);
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));
    await userEvent.click(toggleIn(1)!);
    await settle();
    expect(outline()).toEqual(['2 Medicine', '1 Clinic']);
    expect(document.querySelector('wj-grid-paginator')!.textContent).toContain('of 5');
  });

  it('does not group, and offers no grouping', async () => {
    await setUp((h) => h.groupBy.set(['beds']));
    expect(outline()).toHaveLength(4);
    expect(gridElement().querySelector('.row-group')).toBeNull();
    await focusHeader(1);
    await press('{Alt>}{ArrowDown}{/Alt}');
    expect(findItem('Sort ascending')).toBeDefined();
    expect(findItem('Group by Beds')).toBeUndefined();
  });
});

describe('the label cell of a tree (#286, D5)', () => {
  it('starts what a template draws beside the button, block or not', async () => {
    await setUp((h) => {
      h.links.set(true);
      h.blocks.set(true);
    });
    const [label, toggle] = ['a', 'button.tree-toggle'].map((part) =>
      labelOf(1).querySelector(part)!.getBoundingClientRect(),
    );
    expect(label.left).toBeGreaterThanOrEqual(toggle.right - 4);
    expect(Math.abs(label.top + label.height / 2 - toggle.top - toggle.height / 2)).toBeLessThan(3);
  });

  it('keeps the button of a deep row in its cell', async () => {
    const chain = Array.from({ length: 30 }, (_, id) => unit(id, `Unit ${id}`, id - 1, id));
    await setUp((h) => {
      h.rowsOpenByDefault.set(true);
      h.rows.set(chain);
    });
    gridElement().scrollTop = 10_000;
    await settle();
    const last = bodyRows().at(-2)!;
    const [box, toggle] = ['.in-group', 'button.tree-toggle'].map((part) =>
      last.querySelector(part)!.getBoundingClientRect(),
    );
    expect(last.getAttribute('aria-level')).toBe('29');
    expect(toggle.right).toBeLessThan(box.right - 40);
  });

  it('names a cell without its button', async () => {
    await setUp();
    const ids = labelOf(1).getAttribute('aria-labelledby')!.split(' ');
    const name = ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join('');
    expect(name).toBe('Surgery');
  });
});

describe('a tree with filters (#286, D3)', () => {
  it('shows what matches with the rows above it, open whatever `openRows` says', async () => {
    await setUp((h) => h.open.set({}));
    host.quick.set('ward 1');
    await settle();
    expect(outline()).toEqual(['1 Hospital, not a match', '2 Surgery, not a match', '3 Ward 1']);
    expect(bodyRows().map((row) => row.classList.contains('context'))).toEqual([true, true, false]);
    expect(host.open()).toEqual({});
  });

  it('leaves out what does not match under a row that does, and its button', async () => {
    await setUp();
    host.quick.set('hospital');
    await settle();
    expect(outline()).toEqual(['1 Hospital']);
    expect(toggleIn(0)).toBeNull();
    expect(labelOf(0).getAttribute('aria-expanded')).toBeNull();
  });

  it('keeps what the user closes until the filters change, apart from `openRows`', async () => {
    await setUp();
    host.quick.set('ward');
    await settle();
    await userEvent.click(toggleIn(1)!);
    await settle();
    expect(outline()).toEqual([
      '1 Hospital, not a match',
      '2 Surgery, not a match',
      '1 Clinic, not a match',
      '2 Ward 3',
    ]);
    expect(host.open()).toEqual({ 1: true });
    host.api.closeAllRows();
    await settle();
    expect(outline()).toHaveLength(2);
    host.quick.set('ward 2');
    await settle();
    expect(outline()).toHaveLength(3);
    host.quick.set('');
    await settle();
    expect(outline()).toEqual(['1 Hospital', '2 Surgery', '2 Medicine', '1 Clinic']);
  });

  it('opens to what a filter across columns leaves, and forgets what was closed', async () => {
    const withBeds = (value: number): WjGridCombinedFilter => ({
      join: 'and',
      items: [{ columnId: 'beds', operator: 'equals', value }],
    });
    await setUp((h) => {
      h.open.set({});
      h.combinedFilter.set(withBeds(7));
    });
    expect(outline()).toEqual(['1 Clinic, not a match', '2 Ward 3']);
    await userEvent.click(toggleIn(0)!);
    await settle();
    expect(outline()).toEqual(['1 Clinic, not a match']);
    host.combinedFilter.set(withBeds(2));
    await settle();
    host.combinedFilter.set(withBeds(7));
    await settle();
    expect(outline()).toHaveLength(2);
    expect(host.open()).toEqual({});
  });

  it('opens nothing for the filter of the app', async () => {
    const least = signal(8);
    await setUp((h) => h.rowFilter.set((row) => row.beds >= least()));
    expect(outline()).toEqual(['1 Hospital, not a match', '2 Surgery']);
    expect(labelOf(1).getAttribute('aria-expanded')).toBe('false');
    least.set(25);
    await settle();
    expect(outline()).toEqual(['1 Hospital, not a match', '2 Surgery, not a match']);
  });

  it('selects no row that does not match', async () => {
    await setUp((h) => h.selects.set(true));
    host.quick.set('ward 1');
    await settle();
    const boxes = [...gridElement().querySelectorAll<HTMLInputElement>('.sizer .select > input')];
    expect(boxes.map(({ disabled }) => disabled)).toEqual([false, false, false]);
    await goTo(0, 1);
    await press(' ');
    expect(host.selected()).toEqual([4]);
    await press('{Control>}a{/Control}');
    expect(host.selected()).toEqual([]);
  });

  it('empties no cell of a row that does not match', async () => {
    await setUp((h) => h.marks.set(true));
    host.quick.set('ward 1');
    await settle();
    await goTo(0, 1);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    await press('{Delete}');
    expect(changedIds()).toEqual([4]);
  });

  it('neither pastes on nor fills a row that does not match', async () => {
    await setUp((h) => h.marks.set(true));
    host.quick.set('ward 1');
    await settle();
    await goTo(0, 1);
    paste('71\n72\n73');
    await settle();
    expect(host.changes.flatMap(({ changes }) => changes.map(({ value }) => value))).toEqual([73]);
    expect(liveRegionText()).toContain('2');
    host.changes.length = 0;
    await goTo(0, 1);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    await press('{Control>}d{/Control}');
    expect(changedIds()).toEqual([4]);
  });

  it('leaves them out of a range of rows, and shows in part one selected before', async () => {
    await setUp((h) => {
      h.selects.set(true);
      h.selected.set([2]);
    });
    host.quick.set('ward');
    await settle();
    const box = bodyRows()[1].querySelector<HTMLInputElement>('.select > input')!;
    expect([box.checked, box.indeterminate]).toEqual([false, true]);
    await goTo(1, 1);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([2, 3, 4]);
  });
});

describe('a tree of cards (#286, D5)', () => {
  it('opens by the button of a card and by its keys', async () => {
    await setUp((h) => {
      h.cards.set(true);
      h.selects.set(true);
    });
    expect(outline()).toEqual(['1 Hospital', '2 Surgery', '2 Medicine', '1 Clinic']);
    await userEvent.click(toggleIn(1)!);
    await settle();
    expect(outline()).toHaveLength(6);
    await press('{ArrowLeft}');
    expect(outline()).toHaveLength(4);
    await press('{ArrowLeft}');
    expect(active().textContent).toContain('Hospital');
    expect(active().getAttribute('aria-expanded')).toBe('true');
    const name = document.getElementById(active().getAttribute('aria-labelledby')!)!;
    expect(name.textContent!.trim()).toMatch(/^Hospital/);
    expect(name.querySelector('button')).toBeNull();
    await press('{Enter}');
    expect(outline()).toEqual(['1 Hospital', '1 Clinic']);
  });

  it('starts further in for each level, three at most', async () => {
    const chain = Array.from({ length: 6 }, (_, id) => unit(id, `Unit ${id}`, id - 1, id));
    await setUp((h) => {
      h.cards.set(true);
      h.rowsOpenByDefault.set(true);
      h.rows.set(chain);
    });
    const lefts = bodyRows().map(
      (row) => toggleIn(0) && row.querySelector('.card-title')!.getBoundingClientRect().left,
    );
    expect(lefts.map((left) => (left! - lefts[0]!) / 16)).toEqual([0, 1.25, 2.5, 3.75, 3.75, 3.75]);
  });
});
