import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_IT,
  WjGrid,
  WjGridColumn,
  WjGridIntl,
  WjGridPaginator,
  WjGridSortControl,
  WjGridSortKey,
  WjGridState,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, announcement, headerCell, useGrid } from './testing/grid-dom';
import { measured } from './testing/cards-host';
import { Person, people } from './testing/people';

/*
 * The sort control of the cards (#606) in a real browser, on a real grid: placed before the grid
 * that it names, as an app would.
 */

const CARDS = 22.5;
const TABLE = 60;

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridSortControl],
  styles: '.flexed { display: flex }',
  template: `
    <div [style.width.rem]="width()">
      <wj-grid-sort-control class="flexed" [for]="isBound() ? grid : other" />
      <wj-grid
        #grid
        ariaLabel="People"
        growWithRows
        [cardBelow]="40"
        [columns]="columns()"
        [error]="error()"
        [loading]="loading()"
        [rows]="rows()"
        [rowId]="rowId"
        [(sort)]="sort"
        [(visibility)]="visibility"
        (stateChange)="states.push($event)"
      />
      <wj-grid-paginator [for]="grid" [pageSize]="5" [(pageIndex)]="pageIndex" />
    </div>
    <button type="button" id="outside">Outside</button>
  `,
})
class SortHost {
  readonly width = signal(CARDS);
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, rowHeader: true },
    {
      id: 'age',
      header: 'Age',
      field: 'age',
      type: 'number',
      sortable: true,
      hideBelow: 50,
      hideable: true,
    },
    { id: 'city', header: 'City', field: 'city' },
  ]);
  readonly rows = signal<readonly Person[]>(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly error = signal(false);
  readonly loading = signal(false);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly pageIndex = signal(0);
  readonly isBound = signal(true);
  readonly other = {};
  readonly states: WjGridState[] = [];
}

let fixture: ComponentFixture<SortHost>;
let host: SortHost;

async function setUp(configure: (h: SortHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SortHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await measured();
}

function control(): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector('wj-grid-sort-control')!;
}

function select(): HTMLSelectElement {
  return control().querySelector('select')!;
}

function labels(): string[] {
  return Array.from(select().options, (option) => option.text.trim());
}

function shownSort(): string {
  return select().selectedOptions[0].text.trim();
}

async function choose(label: string): Promise<void> {
  await userEvent.selectOptions(select(), label);
  await measured();
}

function firstCard(): string {
  return (fixture.nativeElement as HTMLElement).querySelector('.sizer [data-wj-grid-card]')!
    .textContent!;
}

const asc = (columnId: string): WjGridSortKey => ({ columnId, direction: 'asc' });
const desc = (columnId: string): WjGridSortKey => ({ columnId, direction: 'desc' });

describe('WjGridSortControl (#606)', () => {
  it('offers both directions of each sortable column of a card, in its language', async () => {
    await setUp();
    expect(control().querySelector('label')!.textContent).toContain('Sort by');
    expect(labels()).toEqual([
      'Not sorted',
      'Name, ascending',
      'Name, descending',
      'Age, ascending',
      'Age, descending',
    ]);
    expect(shownSort()).toBe('Not sorted');

    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await measured();
    expect(control().querySelector('label')!.textContent).toContain('Ordina per');
    expect(labels()[1]).toBe(`Name, ${WJ_GRID_IT.texts.sortAscending}`);
  });

  it('offers no column that the user hid', async () => {
    await setUp((h) => h.visibility.set({ age: false }));
    expect(labels()).toEqual(['Not sorted', 'Name, ascending', 'Name, descending']);
  });

  it('sorts as a header does: the first page, a state change and one announcement', async () => {
    await setUp((h) => h.pageIndex.set(2));
    const ages = host.rows().map((row) => row.age);
    host.states.length = 0;

    await choose('Age, descending');
    expect(host.sort()).toEqual([desc('age')]);
    expect(firstCard()).toContain(`${Math.max(...ages)}`);
    expect(host.pageIndex()).toBe(0);
    expect(host.states.map((state) => state.sort)).toEqual([[desc('age')]]);
    expect(announcement()).toBe('Sorted by Age, descending');
    expect(shownSort()).toBe('Age, descending');
    expect(document.activeElement?.closest('wj-grid')).toBeNull();

    await choose('Not sorted');
    expect(host.sort()).toEqual([]);
    expect(announcement()).toBe('Not sorted');
  });

  it('shows a sort made elsewhere, by several keys too, until the user picks one', async () => {
    await setUp();
    host.sort.set([asc('name')]);
    await measured();
    expect(shownSort()).toBe('Name, ascending');

    host.sort.set([asc('name'), desc('age')]);
    await measured();
    expect(shownSort()).toBe('Sorted by Name, ascending, then by Age, descending');
    expect(select().selectedOptions[0].disabled).toBe(true);

    await choose('Age, ascending');
    expect(host.sort()).toEqual([asc('age')]);
    expect(labels()).toHaveLength(5);
    expect(shownSort()).toBe('Age, ascending');
  });

  it('shows a sort by a column that the user hid', async () => {
    await setUp((h) => {
      h.visibility.set({ age: false });
      h.sort.set([asc('age')]);
    });
    expect(shownSort()).toBe('Sorted by Age, ascending');
  });

  it('shows only with cards that sort, whatever `display` the app sets', async () => {
    await setUp();
    expect(getComputedStyle(control()).display).toBe('flex');

    host.width.set(TABLE);
    await measured();
    expect(getComputedStyle(control()).display).toBe('none');

    host.width.set(CARDS);
    await measured();
    expect(getComputedStyle(control()).display).toBe('flex');
    host.columns.update((columns) => columns.map((column) => ({ ...column, sortable: false })));
    await measured();
    expect(getComputedStyle(control()).display).toBe('none');
  });

  it('stays while the cards are loading, empty or in error', async () => {
    await setUp((h) => h.error.set(true));
    expect(getComputedStyle(control()).display).toBe('flex');

    host.error.set(false);
    host.rows.set([]);
    await measured();
    expect(getComputedStyle(control()).display).toBe('flex');

    host.loading.set(true);
    await measured();
    expect(getComputedStyle(control()).display).toBe('flex');
  });

  it('gives its focus to the active card when no column sorts any more', async () => {
    await setUp();
    select().focus();
    host.columns.update((columns) => columns.map((column) => ({ ...column, sortable: false })));
    await measured();
    expect(active().hasAttribute('data-wj-grid-card')).toBe(true);
    expect(active().closest('wj-grid')).not.toBeNull();
  });

  it('gives its focus to the active cell when the table comes back', async () => {
    await setUp();
    select().focus();
    host.width.set(TABLE);
    await measured();
    expect(active().dataset['row']).toBe('1');
    expect(active().closest('wj-grid')).not.toBeNull();
  });

  it('gives its focus to a header when the table that comes back has no rows to show', async () => {
    await setUp();
    select().focus();
    host.error.set(true);
    host.width.set(TABLE);
    await measured();
    expect(active()).toBe(headerCell('Name'));
  });

  it('leaves focus elsewhere on the page alone', async () => {
    await setUp();
    const outside = document.getElementById('outside')!;
    outside.focus();
    host.width.set(TABLE);
    await measured();
    expect(document.activeElement).toBe(outside);
  });

  it('is hidden, with a warning, for something that is not a grid, until it names one', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.isBound.set(false));
    expect(getComputedStyle(control()).display).toBe('none');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wj-grid-sort-control: `for`'));
    warn.mockRestore();

    host.isBound.set(true);
    await measured();
    expect(labels()).toHaveLength(5);
  });

  it('fits a phone of 320 px, at 200 % text too', async () => {
    await setUp((h) => h.sort.set([asc('name'), desc('age')]));
    const box = control().parentElement!;
    box.style.width = '320px';
    for (const size of ['', '200%']) {
      document.documentElement.style.fontSize = size;
      await measured();
      const isOverflowing = control().scrollWidth > control().clientWidth;
      const width = select().getBoundingClientRect().right - box.getBoundingClientRect().left;
      document.documentElement.style.removeProperty('font-size');
      expect(isOverflowing).toBe(false);
      expect(width).toBeLessThanOrEqual(320);
    }
  });
});
