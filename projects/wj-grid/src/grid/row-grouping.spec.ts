import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridApi,
  type WjGridCellChange,
  type WjGridCellRange,
  type WjGridColumn,
  WjGridPaginator,
  WjGridRowGroupLabel,
  type WjGridSortKey,
  type WjGridState,
  WjGridSortControl,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  findCell,
  glyph,
  gridElement,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/* Rows in groups on a real grid (#285). Row `i` shown is at `aria-rowindex` `i + 2`. */

interface Shift {
  readonly id: number;
  readonly ward: string | null;
  readonly role: string;
  readonly name: string;
  readonly hours: number;
}

function shift(id: number, ward: string | null, role: string, hours: number): Shift {
  return { id, ward, role, name: `N${id}`, hours };
}

const SHIFTS: readonly Shift[] = [
  shift(1, 'B', 'Nurse', 8),
  shift(2, 'A', 'Nurse', 6),
  shift(3, 'A', 'Doctor', 12),
  shift(4, null, 'Nurse', 4),
  shift(5, 'A', 'Nurse', 8),
  shift(6, 'B', 'Doctor', 10),
];

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridRowGroupLabel, WjGridSortControl],
  template: `
    <wj-grid-sort-control [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="Shifts"
      [style.height.rem]="40"
      [style.width.rem]="cards() ? 20 : 60"
      [cardBelow]="cards() ? 40 : undefined"
      [attr.dir]="dir()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [rowGroupsOpenByDefault]="isOpen()"
      [rowGroupFooters]="footers()"
      [rowGroupSelection]="groupSelection()"
      [selectAllRows]="selectAllRows()"
      [rowSelection]="mode()"
      [selectOnClick]="selectOnClick()"
      [cellSelection]="marks()"
      [undo]="marks()"
      [cellMenu]="cellMenu"
      [flashChanges]="flashes()"
      [rowMinHeight]="rowMinHeight"
      [rowClass]="rowClass"
      [cellClass]="cellClass"
      [(groupBy)]="groupBy"
      [(openRowGroups)]="open"
      [(selectedKeys)]="selected"
      [(sort)]="sort"
      [(quickFilter)]="search"
      (apiReady)="api = $event"
      (stateChange)="states.push($event)"
      (cellRangeChange)="range = $event"
      (cellsChange)="changes = $event.changes"
    >
      @if (ownLabel()) {
        <ng-template let-value let-rows="rows" [wjGridRowGroupLabel]="rows()"
          >{{ value }} of {{ rows[0].name }} <button type="button">Print</button></ng-template
        >
      }
    </wj-grid>
    @if (pageSize(); as size) {
      <wj-grid-paginator [for]="grid" [pageSize]="size" [(pageIndex)]="pageIndex" />
    }
  `,
})
class GroupingHost {
  readonly hasSelector = signal(false);
  readonly hasTotals = signal(true);
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    ...(this.hasSelector() ? [{ id: 'pick', header: '', rowSelector: true, width: 3 }] : []),
    { id: 'name', header: 'Name', field: 'name', editable: true, sortable: true },
    { id: 'ward', header: 'Ward', field: 'ward', groupable: true, sortable: true, hideable: true },
    { id: 'role', header: 'Role', field: 'role', groupable: true, editable: true },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      aggregate: this.hasTotals() ? 'sum' : undefined,
      sortable: true,
      editable: true,
    },
  ]);
  readonly rows = signal(SHIFTS);
  readonly rowId = (row: Shift): number => row.id;
  readonly groupBy = signal<readonly string[]>(['ward']);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly isOpen = signal(true);
  readonly footers = signal(false);
  readonly groupSelection = signal(true);
  readonly selectAllRows = signal<'filtered' | 'all'>('filtered');
  readonly mode = signal<'single' | 'multiple' | undefined>(undefined);
  readonly selectOnClick = signal(false);
  readonly marks = signal(false);
  readonly cards = signal(false);
  readonly ownLabel = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly selected = signal<readonly unknown[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly search = signal('');
  readonly pageSize = signal(0);
  readonly pageIndex = signal(0);
  readonly states: WjGridState[] = [];
  readonly classed: unknown[] = [];
  readonly flashes = signal(false);
  readonly cellMenu = vi.fn(() => [{ label: 'Open', run: () => undefined }]);
  readonly rowMinHeight = (row: Shift): number => {
    this.classed.push(row);
    return row.id === 2 ? 5 : 0;
  };
  readonly rowClass = (row: Shift): string => {
    this.classed.push(row);
    return '';
  };
  readonly cellClass = (_: unknown, row: Shift): string => {
    this.classed.push(row);
    return '';
  };
  api!: WjGridApi<Shift>;
  range: WjGridCellRange<Shift> | null = null;
  changes: readonly WjGridCellChange<Shift>[] = [];
}

let fixture: ComponentFixture<GroupingHost>;
let host: GroupingHost;

async function setUp(configure: (h: GroupingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(GroupingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function rowElements(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > [role=row]')).sort(
    (a, b) => Number(a.ariaRowIndex) - Number(b.ariaRowIndex),
  );
}

/** What each row says first: a label, or a name. */
function firstCells(column = 0): string[] {
  return rowElements().map((row) => {
    const own = row.querySelector<HTMLElement>(`[data-col="${column}"]`)!;
    return own.textContent!.trim().replace(/\s+/g, ' ');
  });
}

function rowOf(index: number): HTMLElement {
  return rowElements()[index];
}

async function goTo(index: number, column = 0): Promise<void> {
  cell(index + 2, column).focus();
  await settle();
}

/** Its level, its place in its group and how many are there. */
const place = (index: number): (string | null)[] =>
  ['aria-level', 'aria-posinset', 'aria-setsize'].map((name) => rowOf(index).getAttribute(name));

const label = (index: number): HTMLElement =>
  rowOf(index).querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!;

const A = '[["ward","A"]]';
const B = '[["ward","B"]]';

describe('rows in groups (#285)', () => {
  it('shows a row for each value, blanks last, with its count and totals (D2, D4, D5)', async () => {
    await setUp();
    expect(firstCells()).toEqual([
      'A (3)',
      'N2',
      'N3',
      'N5',
      'B (2)',
      'N1',
      'N6',
      'Blank (1)',
      'N4',
    ]);
    expect(cell(2, 3).textContent!.trim()).toBe('26');
    expect(cell(6, 3).textContent!.trim()).toBe('18');
    expect(cell(2, 1).textContent!.trim()).toBe('');
  });

  it('is a grid of rows as they are without groupBy (D3)', async () => {
    await setUp((h) => h.groupBy.set([]));
    expect(gridElement().querySelector('[role=treegrid]')).toBeNull();
    expect(gridElement().querySelector('[role=grid]')).not.toBeNull();
    expect(rowOf(0).hasAttribute('aria-level')).toBe(false);
    expect(firstCells()).toEqual(['N1', 'N2', 'N3', 'N4', 'N5', 'N6']);
  });

  it('does nothing for columns that do not group, and groups by hidden ones (D1)', async () => {
    await setUp((h) => h.groupBy.set(['name', 'gone', 'ward', 'ward']));
    expect(firstCells().filter((text) => text.includes('('))).toHaveLength(3);
    host.api.setState({ groupBy: ['ward'], visibility: { ward: false } });
    await settle();
    expect(firstCells()[0]).toBe('A (3)');
  });

  it('says its levels, places and state to assistive technologies (D9)', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role']));
    const table = gridElement().querySelector('[role=treegrid]')!;
    expect(table.getAttribute('aria-rowcount')).toBe('15');
    // A > Doctor > N3; A > Nurse > N2, N5
    expect(firstCells().slice(0, 6)).toEqual([
      'A (3)',
      'Doctor (1)',
      'N3',
      'Nurse (2)',
      'N2',
      'N5',
    ]);
    expect(place(0)).toEqual(['1', '1', '3']);
    expect(place(3)).toEqual(['2', '2', '2']);
    expect(place(5)).toEqual(['3', '2', '2']);
    expect(cell(2, 0).getAttribute('role')).toBe('rowheader');
    expect(cell(2, 0).getAttribute('aria-expanded')).toBe('true');
    expect(cell(2, 3).hasAttribute('aria-expanded')).toBe(false);
  });

  it('never gives a group to the classes and the heights of the app (D3)', async () => {
    await setUp();
    expect(host.classed.length).toBeGreaterThan(0);
    expect(host.classed.every((row) => SHIFTS.includes(row as Shift))).toBe(true);
  });

  it('draws the label of the app, whose rows it gets (D5)', async () => {
    await setUp((h) => h.ownLabel.set(true));
    expect(firstCells()[0]).toBe('A of N2 Print');
  });

  it('orders the groups by their column or by a total, then by value (D2)', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'ward', direction: 'desc' }]));
    const groups = (): string[] => firstCells().filter((text) => text.includes('('));
    expect(groups()).toEqual(['B (2)', 'A (3)', 'Blank (1)']);
    host.sort.set([{ columnId: 'hours', direction: 'asc' }]);
    await settle();
    expect(groups()).toEqual(['Blank (1)', 'B (2)', 'A (3)']);
    expect(firstCells().slice(5)).toEqual(['A (3)', 'N2', 'N5', 'N3']);
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await settle();
    expect(firstCells().slice(0, 4)).toEqual(['A (3)', 'N5', 'N3', 'N2']);
  });

  it('counts and adds only the rows that pass the filters (D2)', async () => {
    await setUp((h) => h.search.set('nurse'));
    expect(firstCells()).toEqual(['A (2)', 'N2', 'N5', 'B (1)', 'N1', 'Blank (1)', 'N4']);
    expect(cell(2, 3).textContent!.trim()).toBe('14');
  });
});

describe('opening and closing groups (#285, D7)', () => {
  it('toggles with Enter on any cell, says so, and keeps the focus', async () => {
    await setUp();
    await goTo(0, 2);
    await press('{Enter}');
    expect(firstCells()).toEqual(['A (3)', 'B (2)', 'N1', 'N6', 'Blank (1)', 'N4']);
    expect(host.open()).toEqual({ [A]: false });
    expect(announcement()).toBe('A closed');
    expect(active()).toBe(cell(2, 2));
    expect(host.states).toHaveLength(1);
    await press('{Enter}');
    expect(announcement()).toBe('A open, 3 rows');
    expect(firstCells()).toHaveLength(9);
  });

  it('uses Left and Right on the label only, and Left goes to the group around', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role']));
    await goTo(1);
    await press('{ArrowLeft}');
    expect(firstCells().slice(0, 3)).toEqual(['A (3)', 'Doctor (1)', 'Nurse (2)']);
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));
    await press('{ArrowRight}');
    expect(active()).toBe(cell(2, 1));
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));
    await press('{ArrowLeft}{ArrowRight}');
    expect(rowOf(0).querySelector('[aria-expanded=true]')).not.toBeNull();
  });

  it('mirrors Left and Right in right-to-left', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await goTo(0);
    await press('{ArrowRight}');
    expect(host.open()).toEqual({ [A]: false });
    await press('{ArrowLeft}');
    expect(host.open()).toEqual({ [A]: true });
  });

  it('toggles with a click on the label, which selects nothing', async () => {
    await setUp((h) => {
      h.mode.set('multiple');
      h.selectOnClick.set(true);
    });
    await userEvent.click(label(0));
    await settle();
    expect(host.open()).toEqual({ [A]: false });
    expect(host.selected()).toEqual([]);
    await userEvent.click(cell(2, 1));
    await settle();
    expect(host.selected()).toEqual([2, 3, 5]);
  });

  it('moves focus to the closed group that has the active row (heirOf)', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role']));
    await goTo(5);
    host.open.set({ [A]: false });
    await settle();
    expect(active()).toBe(cell(2, 0));
    expect(active().textContent).toContain('A (3)');
  });

  it('moves focus along when an edit puts the row in a closed group', async () => {
    await setUp((h) => h.open.set({ [B]: false }));
    await goTo(1);
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, ward: 'B' } : row)));
    await settle();
    expect(firstCells().slice(0, 4)).toEqual(['A (2)', 'N3', 'N5', 'B (3)']);
    expect(active()).toBe(cell(5, 0));
  });

  it('opens and closes them all, those inside too, for the app (D1)', async () => {
    await setUp((h) => {
      h.groupBy.set(['ward', 'role']);
      h.isOpen.set(false);
    });
    expect(firstCells()).toEqual(['A (3)', 'B (2)', 'Blank (1)']);
    host.api.openAllRowGroups();
    await settle();
    expect(firstCells()).toHaveLength(14);
    host.api.closeAllRowGroups();
    await settle();
    expect(firstCells()).toHaveLength(3);
  });
});

describe('grouping by the user (#285, D8)', () => {
  it('adds and removes levels from the header menu, and announces them', async () => {
    await setUp((h) => h.groupBy.set([]));
    fakeDelays();
    glyph('Role')!.click();
    await settle();
    item('Group by Role').click();
    await elapse();
    expect(host.groupBy()).toEqual(['role']);
    expect(announcement()).toBe('Grouped by Role');
    glyph('Ward')!.click();
    await settle();
    item('Group by Ward').click();
    await elapse();
    expect(host.groupBy()).toEqual(['role', 'ward']);
    expect(announcement()).toBe('Grouped by Role, then by Ward');
    glyph('Role')!.click();
    await settle();
    item('Stop grouping by Role').click();
    await elapse();
    expect(host.groupBy()).toEqual(['ward']);
    glyph('Name')!.click();
    await settle();
    item('Stop grouping').click();
    await elapse();
    expect(host.groupBy()).toEqual([]);
    expect(announcement()).toBe('Not grouped');
  });

  it('is in the state, and comes back from it (D1)', async () => {
    await setUp();
    await goTo(0);
    await press('{Enter}');
    const saved = JSON.parse(JSON.stringify(host.api.getState())) as WjGridState;
    expect(saved.groupBy).toEqual(['ward']);
    host.api.setState({});
    await settle();
    expect(firstCells()).toHaveLength(6);
    host.api.setState(saved);
    await settle();
    expect(firstCells()[1]).toBe('B (2)');
  });
});

describe('selecting groups (#285, D10)', () => {
  const box = (index: number): HTMLInputElement =>
    rowOf(index).querySelector<HTMLInputElement>('input[type=checkbox]')!;

  async function setUpSelection(more: (h: GroupingHost) => void = () => undefined): Promise<void> {
    await setUp((h) => {
      h.mode.set('multiple');
      h.hasSelector.set(true);
      more(h);
    });
  }

  it('selects the rows of a group with Space, and says all, some or none', async () => {
    await setUpSelection();
    await goTo(0, 1);
    await press(' ');
    expect(host.selected()).toEqual([2, 3, 5]);
    expect(box(0).checked).toBe(true);
    expect(rowOf(0).getAttribute('aria-selected')).toBe('true');
    await goTo(1, 1);
    await press(' ');
    expect(host.selected()).toEqual([3, 5]);
    expect(box(0).indeterminate).toBe(true);
    expect(rowOf(0).getAttribute('aria-selected')).toBe('false');
    await goTo(0, 1);
    await press(' ');
    expect(host.selected()).toEqual([3, 5, 2]);
    await press(' ');
    expect(host.selected()).toEqual([]);
    expect(box(0).indeterminate).toBe(false);
  });

  it('names the checkbox by the group, and a click on it does not toggle the group', async () => {
    await setUpSelection();
    expect(box(4).getAttribute('aria-label')).toBe('Select the rows of B');
    await userEvent.click(box(4));
    await settle();
    expect(host.selected()).toEqual([1, 6]);
    expect(host.open()).toEqual({});
  });

  it('extends over closed groups with their rows, and never shrinks over open ones', async () => {
    await setUpSelection((h) => h.open.set({ [B]: false }));
    await goTo(3, 1);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([5, 1, 6]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([5, 1, 6]);
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([5, 1, 6, 4]);
  });

  it('keeps the rows of an open group while a range grows from it', async () => {
    await setUpSelection();
    await goTo(0, 1);
    await press(' ');
    await press('{Shift>}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([2, 3, 5]);
  });

  it('has no group checkboxes without rowGroupSelection, nor in single mode', async () => {
    await setUpSelection((h) => h.groupSelection.set(false));
    expect(box(0)).toBeNull();
    expect(rowOf(0).hasAttribute('aria-selected')).toBe(false);
    await goTo(0, 1);
    await press(' ');
    expect(host.selected()).toEqual([]);
    host.groupSelection.set(true);
    host.mode.set('single');
    await settle();
    expect(box(0)).toBeNull();
    await press(' ');
    expect(host.selected()).toEqual([]);
  });

  it('takes the rows of closed groups with Ctrl+A, and with "all" the filtered ones', async () => {
    await setUpSelection((h) => {
      h.isOpen.set(false);
      h.search.set('doctor');
    });
    await goTo(0, 1);
    await press('{Control>}a{/Control}');
    expect([...host.selected()].sort()).toEqual([3, 6]);
    host.selectAllRows.set('all');
    await settle();
    const header = gridElement().querySelector<HTMLInputElement>('.header input')!;
    expect(header.indeterminate).toBe(true);
    host.api.selectAll();
    await settle();
    expect([...host.selected()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(header.checked).toBe(true);
  });
});

describe('cells of group rows (#285, D11)', () => {
  function clipboardEvent(type: 'copy' | 'paste', text?: string): DataTransfer {
    const clipboardData = new DataTransfer();
    if (text !== undefined) {
      clipboardData.setData('text/plain', text);
    }
    active().dispatchEvent(
      new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData }),
    );
    return clipboardData;
  }

  it('copies what they show, and gives the app only its rows', async () => {
    await setUp((h) => h.marks.set(true));
    await goTo(0);
    await press('{Shift>}{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}');
    expect(host.range!.rows.map((row) => row.id)).toEqual([2]);
    expect(clipboardEvent('copy').getData('text/plain')).toBe('A (3)\t\t\t26\r\nN2\tA\tNurse\t6');
  });

  it('are left alone by Delete, a paste, a fill and typing', async () => {
    await setUp((h) => h.marks.set(true));
    await goTo(3, 2);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    await press('{Delete}');
    expect(host.changes.map(({ row }) => row.id)).toEqual([5, 1]);
    host.changes = [];
    clipboardEvent('paste', 'Porter');
    await settle();
    expect(host.changes.map(({ row }) => row.id)).toEqual([5, 1]);
    await goTo(4, 2);
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    host.changes = [];
    await press('{Control>}d{/Control}');
    expect(host.changes.map(({ row, value }) => [row.id, value])).toEqual([[6, 'Nurse']]);
    host.changes = [];
    await goTo(0, 2);
    await press('x{F2}{Delete}');
    expect(host.changes).toEqual([]);
    expect(gridElement().querySelector('.editing')).toBeNull();
  });
});

describe('groups and pages (#285, D12)', () => {
  it('counts the rows shown, and goes to the first page when the user groups', async () => {
    await setUp((h) => h.pageSize.set(4));
    expect(firstCells()).toEqual(['A (3)', 'N2', 'N3', 'N5']);
    host.pageIndex.set(1);
    await settle();
    expect(firstCells()).toEqual(['B (2)', 'N1', 'N6', 'Blank (1)']);
    expect(rowOf(1).getAttribute('aria-posinset')).toBe('1');
    await userEvent.click(label(0));
    await settle();
    expect(host.pageIndex()).toBe(1);
    expect(firstCells()).toEqual(['B (2)', 'Blank (1)', 'N4']);
    glyph('Ward')!.click();
    await settle();
    item('Stop grouping by Ward').click();
    await settle();
    expect(host.pageIndex()).toBe(0);
  });
});

describe('groups in cards (#285, D5, D8)', () => {
  it('are cards with their totals, that open with Enter, Left and Right', async () => {
    await setUp((h) => h.cards.set(true));
    expect(rowOf(0).querySelector('dl')!.textContent!.replace(/\s+/g, ' ')).toContain('Hours26');
    const card = cell(1, 0);
    expect(card.getAttribute('aria-expanded')).toBe('true');
    card.focus();
    await settle();
    await press('{ArrowLeft}');
    expect(host.open()).toEqual({ [A]: false });
    await press('{ArrowRight}');
    expect(host.open()).toEqual({ [A]: true });
    await press('{Enter}');
    expect(host.open()).toEqual({ [A]: false });
  });

  it('are chosen beside the sort', async () => {
    await setUp((h) => h.cards.set(true));
    const control = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLSelectElement>(
      'wj-grid-sort-control select',
    )[1];
    expect(control.selectedOptions[0].textContent!.trim()).toBe('Ward');
    await userEvent.selectOptions(control, 'Role');
    await settle();
    expect(host.groupBy()).toEqual(['role']);
    host.groupBy.set(['role', 'ward']);
    await settle();
    expect(control.selectedOptions[0].textContent!.trim()).toBe('Grouped by Role, then by Ward');
    await userEvent.selectOptions(control, 'Not grouped');
    await settle();
    expect(host.groupBy()).toEqual([]);
  });
});

describe('the label column (#285, D5)', () => {
  it('keeps the label out of the column of checkboxes, and in view of a wide grid', async () => {
    await setUp((h) => {
      h.hasSelector.set(true);
      h.mode.set('multiple');
    });
    expect(cell(2, 1).getAttribute('role')).toBe('rowheader');
    expect(findCell(2, 0)!.textContent!.trim()).toBe('');
  });
});

describe('roles of a grouped grid (#285, D9)', () => {
  it('has only rows in rowgroups, and only cells in rows', async () => {
    await setUp((h) => {
      h.hasSelector.set(true);
      h.mode.set('multiple');
    });
    for (const row of rowElements()) {
      expect(row.parentElement!.getAttribute('role')).toBe('rowgroup');
      const roles = Array.from(row.children)
        .filter((child) => child.getAttribute('aria-hidden') !== 'true')
        .map((child) => child.getAttribute('role'));
      expect(roles.every((role) => role === 'gridcell' || role === 'rowheader')).toBe(true);
    }
  });
});

describe('what reads the rows of a grouped grid (#285, D3)', () => {
  it('keeps the focus on a row that changes, and flashes its value but no total', async () => {
    await setUp((h) => h.flashes.set(true));
    await goTo(1);
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, hours: 7 } : row)));
    await settle();
    expect(active()).toBe(cell(3, 0));
    expect(cell(2, 3).textContent!.trim()).toBe('27');
    const flashing = Array.from(gridElement().querySelectorAll('[data-wj-grid-flash]'));
    expect(flashing).toEqual([cell(3, 3)]);
  });

  it('follows a focused row into another open group', async () => {
    await setUp();
    await goTo(1);
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, ward: 'B' } : row)));
    await settle();
    expect(active().textContent!.trim()).toBe('N2');
    expect(active().closest('[role=row]')!.getAttribute('aria-posinset')).toBe('2');
  });

  it('gives a taller row its height, and a group its own', async () => {
    await setUp();
    expect(rowOf(1).offsetHeight).toBe(80);
    expect(rowOf(0).offsetHeight).toBe(rowOf(2).offsetHeight);
  });

  it('asks the app for no menu on a group row', async () => {
    await setUp();
    await goTo(0);
    await press('{Shift>}{F10}{/Shift}');
    expect(host.cellMenu).not.toHaveBeenCalled();
    await goTo(1);
    await press('{Shift>}{F10}{/Shift}');
    expect(host.cellMenu).toHaveBeenCalledOnce();
  });

  it('undoes a change of a row whose group was closed since', async () => {
    await setUp((h) => h.marks.set(true));
    await goTo(1, 2);
    await press('{Delete}');
    expect(host.changes).toMatchObject([{ columnId: 'role', value: '' }]);
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, role: '' } : row)));
    host.open.set({ [A]: false });
    await settle();
    host.api.undo();
    await settle();
    expect(host.changes.map(({ row, value }) => [row.id, value])).toEqual([[2, 'Nurse']]);
  });

  it('keeps the index of the focus when the group row is on another page', async () => {
    await setUp((h) => {
      h.pageSize.set(2);
      h.pageIndex.set(1);
    });
    expect(firstCells()).toEqual(['N3', 'N5']);
    await goTo(1);
    host.open.set({ [A]: false });
    await settle();
    expect(firstCells()).toEqual(['N1', 'N6']);
    expect(active().textContent!.trim()).toBe('N6');
  });
});

describe('clicks on a label that do not toggle (#285, D7)', () => {
  it('leaves a button of the label of the app to it', async () => {
    await setUp((h) => h.ownLabel.set(true));
    await userEvent.click(label(0).querySelector('button')!);
    await settle();
    expect(host.open()).toEqual({});
  });

  it('extends a range with Shift', async () => {
    await setUp((h) => {
      h.mode.set('multiple');
      h.selectOnClick.set(true);
      h.open.set({ [B]: false });
    });
    await userEvent.click(cell(4, 0));
    await userEvent.click(label(4), { modifiers: ['Shift'] });
    await settle();
    expect(host.selected()).toEqual([3, 5, 1, 6]);
    expect(host.open()).toEqual({ [B]: false });
  });
});

describe('what the app hears (#285)', () => {
  it('hears of no range of group rows alone', async () => {
    await setUp((h) => h.marks.set(true));
    await goTo(0);
    await press('{Shift>}{ArrowRight}{/Shift}');
    expect(host.range).toBeNull();
    expect(gridElement().querySelector('[data-wj-grid-range]')).not.toBeNull();
  });

  it('hears of no new state when there are no groups to open', async () => {
    await setUp((h) => h.groupBy.set([]));
    host.api.openAllRowGroups();
    await settle();
    expect(host.states).toEqual([]);
  });
});

describe('footers of groups (#285, D6)', () => {
  const setUpFooters = (more: (h: GroupingHost) => void = () => undefined): Promise<void> =>
    setUp((h) => {
      h.footers.set(true);
      more(h);
    });

  it('come after the rows of an open group, which leaves the totals to them', async () => {
    await setUpFooters((h) => h.open.set({ [B]: false }));
    expect(firstCells()).toEqual([
      'A (3)',
      'N2',
      'N3',
      'N5',
      'Total of A',
      'B (2)',
      'Blank (1)',
      'N4',
      'Total of Blank',
    ]);
    expect(cell(2, 3).textContent!.trim()).toBe('');
    expect(cell(6, 3).textContent!.trim()).toBe('26');
    expect(cell(7, 3).textContent!.trim()).toBe('18');
  });

  it('come after the groups in a group, and count among them', async () => {
    await setUpFooters((h) => h.groupBy.set(['ward', 'role']));
    const texts = firstCells();
    expect(texts.slice(6, 9)).toEqual(['N5', 'Total of Nurse', 'Total of A']);
    expect(place(1)).toEqual(['2', '1', '3']);
    expect(place(6)).toEqual(['3', '2', '3']);
    expect(place(7)).toEqual(['3', '3', '3']);
    expect(place(8)).toEqual(['2', '3', '3']);
    expect(rowOf(7).querySelector('[aria-expanded]')).toBeNull();
  });

  it('are not there when no column has a total', async () => {
    await setUpFooters((h) => h.hasTotals.set(false));
    expect(firstCells()).toHaveLength(9);
  });

  it('go to their group with Left on the label, and do not close it with Enter', async () => {
    await setUpFooters();
    await goTo(4);
    await press('{Enter}');
    expect(host.open()).toEqual({});
    await press('{ArrowRight}');
    expect(active()).toBe(cell(6, 1));
    await press('{ArrowLeft}{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));
  });

  it('give the focus to their group when it closes', async () => {
    await setUpFooters();
    await goTo(4);
    host.open.set({ [A]: false });
    await settle();
    expect(active()).toBe(cell(2, 0));
  });

  it('select nothing, alone or in a range', async () => {
    await setUpFooters((h) => {
      h.mode.set('multiple');
      h.hasSelector.set(true);
      h.selectOnClick.set(true);
    });
    expect(rowOf(4).querySelector('input')).toBeNull();
    expect(rowOf(4).hasAttribute('aria-selected')).toBe(false);
    await goTo(3, 1);
    await press(' ');
    await userEvent.click(cell(6, 2));
    await press(' ');
    expect(host.selected()).toEqual([5]);
    await goTo(3, 1);
    await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selected()).toEqual([5, 1]);
  });

  it('are copied as they show, and left alone by Delete and an edit', async () => {
    await setUpFooters((h) => h.marks.set(true));
    await goTo(4);
    await press('{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}');
    const clipboardData = new DataTransfer();
    active().dispatchEvent(
      new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData }),
    );
    expect(clipboardData.getData('text/plain')).toBe('Total of A\t\t\t26');
    await press('{Delete}');
    await goTo(4, 2);
    await press('x{F2}');
    expect(host.changes).toEqual([]);
    expect(gridElement().querySelector('.editing')).toBeNull();
  });

  it('leave a closed group in an open one its totals', async () => {
    await setUpFooters((h) => {
      h.groupBy.set(['ward', 'role']);
      h.open.set({ '[["ward","A"],["role","Nurse"]]': false });
    });
    expect(firstCells().slice(3, 6)).toEqual(['Total of Doctor', 'Nurse (2)', 'Total of A']);
    expect(cell(2, 3).textContent!.trim()).toBe('');
    expect(cell(6, 3).textContent!.trim()).toBe('14');
  });

  it('count in the pages, and keep their place on them', async () => {
    await setUpFooters((h) => {
      h.pageSize.set(4);
      h.pageIndex.set(1);
    });
    expect(firstCells()).toEqual(['Total of A', 'B (2)', 'N1', 'N6']);
    expect(place(0)).toEqual(['2', '4', '4']);
    await goTo(0);
    await press('{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));
  });

  it('keep the focus when their group moves or its total changes', async () => {
    await setUpFooters();
    await goTo(4);
    host.sort.set([{ columnId: 'ward', direction: 'desc' }]);
    await settle();
    expect(active().textContent!.trim()).toBe('Total of A');
    host.rows.update((rows) => rows.map((row) => (row.id === 2 ? { ...row, hours: 9 } : row)));
    await settle();
    expect(active().textContent!.trim()).toBe('Total of A');
  });

  it('leave the focus at its index when they are switched off', async () => {
    await setUpFooters();
    await goTo(4);
    host.footers.set(false);
    await settle();
    expect(active()).toBe(cell(6, 0));
    expect(active().textContent).toContain('B (2)');
  });

  it('are cards with the totals', async () => {
    await setUpFooters((h) => {
      h.cards.set(true);
      h.rows.set(SHIFTS.slice(0, 2));
    });
    const [group, , footer] = rowElements();
    expect(group.querySelector('dl')).toBeNull();
    expect(footer.textContent!.replace(/\s+/g, ' ').trim()).toBe('Total of A Hours6');
    expect(footer.querySelector('[aria-expanded]')).toBeNull();
  });
});
