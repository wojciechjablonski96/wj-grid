import { Component, TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridPaginator,
  type WjGridRowSelection,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  gridElement,
  headerCell,
  keydown,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* Row selection on a real grid (#275, D1 to D5 and D8). Row `i` is at `aria-rowindex` `i + 2`. */

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      [style.height.rem]="30"
      [style.width.rem]="cards() ? 20 : 50"
      [cardBelow]="cards() ? 40 : undefined"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="hasIds() ? rowId : undefined"
      [pinnedBottomRows]="totals()"
      [rowSelection]="mode()"
      [selectOnClick]="selectOnClick()"
      [selectedKeys]="selected()"
      [error]="error()"
      [attr.dir]="dir()"
      [(sort)]="sort"
      [(quickFilter)]="search"
      (selectedKeysChange)="onSelect($event)"
      (stateChange)="states.push($event)"
    />
    <ng-template #actions
      ><button type="button">Open</button><label>Pick<input type="checkbox" /></label
    ></ng-template>
    <wj-grid-paginator [for]="grid" [pageSize]="10" [(pageIndex)]="pageIndex" />
  `,
})
class SelectionHost {
  private readonly actions = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('actions');
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    { id: 'city', header: 'City', field: 'city', sortable: true },
    { id: 'actions', header: 'Actions', cell: this.actions() },
  ]);
  readonly error = signal(false);
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly copies = signal(false);
  readonly rows = signal(people(30));
  readonly rowId = (row: Person): number => row.id;
  readonly hasIds = signal(true);
  readonly cards = signal(false);
  readonly totals = signal<readonly Person[]>([]);
  readonly mode = signal<WjGridRowSelection | undefined>('multiple');
  readonly selectOnClick = signal(false);
  readonly selected = signal<readonly unknown[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly states: WjGridState[] = [];
  writes = 0;

  onSelect(keys: readonly unknown[]): void {
    this.writes++;
    this.selected.set(this.copies() ? [...keys] : keys);
  }
}

let fixture: ComponentFixture<SelectionHost>;
let host: SelectionHost;

async function setUp(configure: (h: SelectionHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SelectionHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const event = keydown(init);
  await settle();
  return event;
}

const space = (init: KeyboardEventInit = {}): Promise<KeyboardEvent> =>
  press({ key: ' ', ...init });
const down = (init: KeyboardEventInit = {}): Promise<KeyboardEvent> =>
  press({ key: 'ArrowDown', ...init });
const up = (init: KeyboardEventInit = {}): Promise<KeyboardEvent> =>
  press({ key: 'ArrowUp', ...init });

/** Focuses a cell of row `index`. */
async function goTo(index: number): Promise<void> {
  cell(index + 2, 0).focus();
  await settle();
}

function rowElement(index: number): HTMLElement {
  return cell(index + 2, 0).closest<HTMLElement>('[role=row]')!;
}

describe('row selection by keyboard (#275)', () => {
  it('does not exist without rowSelection', async () => {
    await setUp((h) => h.mode.set(undefined));
    await goTo(1);
    await space();
    await press({ key: 'a', ctrlKey: true });
    expect(host.selected()).toEqual([]);
    expect(rowElement(1).hasAttribute('aria-selected')).toBe(false);
    expect(gridElement().querySelector('[role=grid]')!.hasAttribute('aria-multiselectable')).toBe(
      false,
    );
  });

  it('Space selects the row and unselects it, one change each, without a state change', async () => {
    await setUp();
    await goTo(1);
    const event = await space();
    expect(event.defaultPrevented).toBe(true);
    expect(host.selected()).toEqual([1]);
    expect(rowElement(1).getAttribute('aria-selected')).toBe('true');
    expect(rowElement(2).getAttribute('aria-selected')).toBe('false');
    await space({ repeat: true });
    expect(host.selected()).toEqual([1]);
    await space();
    expect(host.selected()).toEqual([]);
    expect(host.writes).toBe(2);
    expect(host.states).toEqual([]);
  });

  it('Shift+Down and Shift+Up grow and shrink a range, keeping what was selected', async () => {
    await setUp((h) => h.selected.set([8]));
    await goTo(1);
    await down({ shiftKey: true });
    await down({ shiftKey: true });
    expect(host.selected()).toEqual([8, 1, 2, 3]);
    expect(active()).toBe(cell(5, 0));
    await up({ shiftKey: true });
    expect(host.selected()).toEqual([8, 1, 2]);
    await up({ shiftKey: true });
    await up({ shiftKey: true });
    expect(host.selected()).toEqual([8, 0, 1]);
  });

  it('a plain move ends the run: Shift+arrow then starts at the active row', async () => {
    await setUp();
    await goTo(1);
    await space();
    await down({ shiftKey: true });
    await down();
    await down();
    await down({ shiftKey: true });
    expect(host.selected()).toEqual([1, 2, 4, 5]);
  });

  it('Shift+Space selects from the anchor, without it only the row', async () => {
    await setUp();
    await goTo(5);
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([5]);
    await space();
    await space();
    await goTo(2);
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([2, 3, 4, 5]);
  });

  it('stays within the data rows of the page, and takes the key at its edge', async () => {
    await setUp((h) => h.totals.set([{ id: 99, name: 'Total', age: 0, city: '' }]));
    await goTo(0);
    expect((await up({ shiftKey: true })).defaultPrevented).toBe(true);
    expect(active()).toBe(cell(2, 0));
    await goTo(9);
    await down({ shiftKey: true });
    expect(active()).toBe(cell(11, 0));
    expect(host.selected()).toEqual([]);
    // The pinned row.
    await down();
    await space();
    expect(active().closest('[role=row]')!.hasAttribute('aria-selected')).toBe(false);
    expect(host.selected()).toEqual([]);
  });

  it('Ctrl+A selects the rows of every page that pass the filters, then unselects them', async () => {
    // P1 and P10 to P19, on two pages; row 5 is hidden.
    await setUp((h) => {
      h.selected.set([5]);
      h.search.set('P1');
    });
    headerCell('City').focus();
    const event = await press({ key: 'a', ctrlKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(host.selected()).toHaveLength(12);
    await press({ key: 'a', metaKey: true });
    expect(host.selected()).toEqual([5]);
  });

  it('starts a new range after a sort, another page or a write from elsewhere', async () => {
    await setUp();
    await goTo(1);
    await space();
    host.selected.set([7]);
    await settle();
    await goTo(3);
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([7, 3]);
    host.sort.set([{ columnId: 'city', direction: 'desc' }]);
    await settle();
    await goTo(0);
    await space({ shiftKey: true });
    expect(host.selected()).toHaveLength(3);
  });

  it('survives a sort, a filter, another page and new row objects with the same ids', async () => {
    await setUp((h) => h.selected.set([1]));
    host.sort.set([{ columnId: 'city', direction: 'desc' }]);
    host.search.set('P2');
    host.pageIndex.set(1);
    await settle();
    host.sort.set([]);
    host.search.set('');
    host.pageIndex.set(0);
    host.rows.set(people(30));
    await settle();
    expect(host.selected()).toEqual([1]);
    expect(rowElement(1).getAttribute('aria-selected')).toBe('true');
  });

  it('uses the row itself as its key without rowId', async () => {
    await setUp((h) => h.hasIds.set(false));
    await goTo(2);
    await space();
    expect(host.selected()).toEqual([host.rows()[2]]);
  });

  it('goes on with a range when the app stores a copy of the keys', async () => {
    await setUp((h) => h.copies.set(true));
    await goTo(1);
    await down({ shiftKey: true });
    await down({ shiftKey: true });
    await up({ shiftKey: true });
    expect(host.selected()).toEqual([1, 2]);
  });

  it('starts a new range after a filter and after another page', async () => {
    await setUp();
    await goTo(1);
    await space();
    host.search.set('P2');
    await settle();
    await goTo(3);
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([1, 22]);
    host.search.set('');
    host.pageIndex.set(1);
    await settle();
    await goTo(4);
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([1, 22, 14]);
  });

  it('selects nothing while the rows are replaced by an error', async () => {
    await setUp();
    await goTo(1);
    host.error.set(true);
    await settle();
    await space();
    await down({ shiftKey: true });
    expect((await press({ key: 'a', ctrlKey: true })).defaultPrevented).toBe(true);
    expect(host.selected()).toEqual([]);
  });

  it('leaves the keys to the widget of an open cell', async () => {
    await setUp();
    cell(3, 2).focus();
    await press({ key: 'Enter' });
    expect(active().textContent).toBe('Open');
    expect((await space()).defaultPrevented).toBe(false);
    await press({ key: 'a', ctrlKey: true });
    expect(host.selected()).toEqual([]);
  });

  it('marks the grid, and the selected rows that scroll into view', async () => {
    await setUp((h) => {
      h.selected.set([9]);
      h.dir.set('rtl');
    });
    const table = gridElement().querySelector('[role=grid]')!;
    expect(table.getAttribute('aria-multiselectable')).toBe('true');
    gridElement().style.height = '10rem';
    await settle();
    gridElement().scrollTop = 1000;
    gridElement().dispatchEvent(new Event('scroll'));
    await settle();
    expect(rowElement(9).getAttribute('aria-selected')).toBe('true');
  });

  it('works on cards', async () => {
    await setUp((h) => h.cards.set(true));
    gridElement().querySelector<HTMLElement>('[data-row="1"]')!.focus();
    await settle();
    await space();
    await down({ shiftKey: true });
    expect(host.selected()).toEqual([0, 1]);
    expect(gridElement().querySelectorAll('[aria-selected=true]')).toHaveLength(2);
  });
});

describe('row selection in single mode (#275)', () => {
  it('holds one row, and has no range and no select all', async () => {
    await setUp((h) => h.mode.set('single'));
    await goTo(1);
    await space();
    await down({ shiftKey: true });
    expect(active()).toBe(cell(3, 0));
    expect((await press({ key: 'a', ctrlKey: true })).defaultPrevented).toBe(true);
    expect(host.selected()).toEqual([1]);
    await down();
    await space({ shiftKey: true });
    expect(host.selected()).toEqual([2]);
    await space();
    expect(host.selected()).toEqual([]);
  });

  it('shows the first key that has a row, and unselects that one', async () => {
    await setUp((h) => {
      h.mode.set('single');
      h.selected.set(['gone', 1, 2]);
    });
    expect(rowElement(1).getAttribute('aria-selected')).toBe('true');
    expect(rowElement(2).getAttribute('aria-selected')).toBe('false');
    await goTo(1);
    await space();
    expect(host.selected()).toEqual([]);
  });
});

describe('row selection by click (#275, selectOnClick)', () => {
  it('is off by default', async () => {
    await setUp();
    await userEvent.click(cell(3, 0));
    expect(host.selected()).toEqual([]);
  });

  it('selects the row alone, with Ctrl one more, with Shift a range', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    await userEvent.click(cell(3, 0));
    expect(host.selected()).toEqual([1]);
    await userEvent.click(cell(5, 1), { modifiers: ['ControlOrMeta'] });
    expect(host.selected()).toEqual([1, 3]);
    await userEvent.click(cell(7, 1), { modifiers: ['Shift'] });
    expect(host.selected()).toEqual([1, 3, 4, 5]);
    expect(document.getSelection()!.isCollapsed).toBe(true);
    expect(active()).toBe(cell(7, 1));
    await userEvent.click(cell(4, 0));
    expect(host.selected()).toEqual([2]);
  });

  it('a first Shift+click selects from the row that was active', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    await goTo(2);
    await userEvent.click(cell(6, 0), { modifiers: ['Shift'] });
    expect(host.selected()).toEqual([2, 3, 4]);
  });

  it('a first Shift+click on a grid without focus selects only its row', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    await userEvent.click(cell(6, 0), { modifiers: ['Shift'] });
    expect(host.selected()).toEqual([4]);
  });

  it('selects nothing on a button or a label of the cell', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    await userEvent.click(cell(3, 2).querySelector('button')!);
    await userEvent.click(cell(3, 2).querySelector('label')!);
    expect(host.selected()).toEqual([]);
  });

  it('selects nothing when the click ends with text marked, or is on a header', async () => {
    await setUp((h) => h.selectOnClick.set(true));
    const target = cell(3, 0);
    document.getSelection()!.selectAllChildren(target);
    target.click();
    document.getSelection()!.removeAllRanges();
    headerCell('City').click();
    await settle();
    expect(host.selected()).toEqual([]);
  });
});

describe('the announcement of a selection (#275, D8)', () => {
  it('counts once after a run of keys, with the rows the filters hide', async () => {
    await setUp((h) => {
      h.selected.set([5, 'gone']);
      h.search.set('P1');
    });
    await goTo(0);
    fakeDelays();
    await down({ shiftKey: true });
    await down({ shiftKey: true });
    expect(announcement()).toBe('');
    await elapse();
    expect(announcement()).toBe('4 rows selected, 1 hidden by the filters');
  });

  it('says when no row is selected, and nothing for a write by the app', async () => {
    await setUp();
    await goTo(0);
    fakeDelays();
    host.selected.set([0]);
    await elapse();
    expect(announcement()).toBe('');
    await space();
    await elapse();
    expect(announcement()).toBe('No row selected');
  });
});
