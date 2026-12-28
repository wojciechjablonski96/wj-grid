import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridFilters,
  WjGridIntl,
  WjGridPaginator,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  cell,
  focusHeader,
  gridElement,
  headerCell,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The filters on a real grid (#272, D8): with the sort, the pages, focus, pinned rows and state. */

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      [style.height.rem]="30"
      [style.width.rem]="50"
      [cardBelow]="cardBelow()"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [pinnedBottomRows]="totals()"
      [(filters)]="filters"
      [(sort)]="sort"
      (stateChange)="changes.push($event)"
      (apiReady)="api = $event"
    >
      <p wjGridEmpty>Nobody</p>
    </wj-grid>
    @if (paged()) {
      <wj-grid-paginator [for]="grid" [pageSize]="5" [(pageIndex)]="pageIndex" />
    }
  `,
})
class FilterHost {
  /** Each name read as text, by a filter or to be drawn. */
  readonly namesRead: unknown[] = [];
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      filterable: true,
      sortable: true,
      hideable: true,
      format: (value) => {
        this.namesRead.push(value);
        return String(value);
      },
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true, sortable: true },
    { id: 'city', header: 'City', field: 'city' },
  ]);
  readonly rows = signal(people(20));
  readonly rowId = (row: Person): number => row.id;
  readonly totals = signal<readonly Person[]>([]);
  readonly filters = signal<WjGridFilters>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly paged = signal(false);
  readonly pageIndex = signal(0);
  readonly changes: WjGridState[] = [];
  api: WjGridApi<Person> | undefined;
}

const OVER_16: WjGridFilters = {
  age: { conditions: [{ operator: 'greaterThan', value: 16 }] },
};

let fixture: ComponentFixture<FilterHost>;
let host: FilterHost;

async function setUp(configure: (h: FilterHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(FilterHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function filterBy(filters: WjGridFilters): Promise<void> {
  host.filters.set(filters);
  await settle();
}

/** `aria-rowcount`: the header and the data rows. */
function rowCount(): string | null | undefined {
  return document.querySelector('[role=grid]')?.getAttribute('aria-rowcount');
}

/** The first cell of each data row, in order. */
function names(): string[] {
  return [...gridElement().querySelectorAll<HTMLElement>('.sizer > [role=row]')]
    .sort((a, b) => Number(a.ariaRowIndex) - Number(b.ariaRowIndex))
    .map((row) => row.querySelector('[role=gridcell], [role=rowheader]')!.textContent!.trim());
}

describe('WjGrid filters', () => {
  it('shows the rows that pass every filter, and all of them again without', async () => {
    await setUp((h) => h.filters.set(OVER_16));
    expect(names()).toEqual(['P17', 'P18', 'P19']);
    expect(rowCount()).toBe('4');

    await filterBy({ ...OVER_16, name: { conditions: [{ operator: 'endsWith', value: '8' }] } });
    expect(names()).toEqual(['P18']);

    await filterBy({});
    expect(rowCount()).toBe('21');
  });

  it('keeps the sort', async () => {
    await setUp((h) => {
      h.sort.set([{ columnId: 'age', direction: 'desc' }]);
      h.filters.set(OVER_16);
    });
    expect(names()).toEqual(['P19', 'P18', 'P17']);
  });

  it('does not filter again for equal filters', async () => {
    const byName = (): WjGridFilters => ({
      name: { conditions: [{ operator: 'contains', value: 'p1' }] },
    });
    await setUp((h) => h.filters.set(byName()));
    host.namesRead.length = 0;
    await filterBy(byName());
    // A row left out is read only to be filtered.
    expect(host.namesRead).not.toContain('P2');
  });

  it('ignores a condition not finished yet without filtering again', async () => {
    const contains = { operator: 'contains', value: 'p1' } as const;
    await setUp((h) => h.filters.set({ name: { conditions: [contains] } }));
    host.namesRead.length = 0;
    await filterBy({ name: { conditions: [contains, { operator: 'contains', value: '' }] } });
    expect(rowCount()).toBe('12');
    expect(host.namesRead).not.toContain('P2');
  });

  it('matches as the new language does when it changes', async () => {
    await setUp((h) => {
      h.rows.set([{ id: 1, name: 'Åsa', age: 1, city: '' }]);
      h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'asa' }] } });
    });
    expect(names()).toEqual(['Åsa']);

    TestBed.inject(WjGridIntl).use({ ...WJ_GRID_EN, locale: 'sv' });
    await settle();
    expect(names()).toEqual([]);
  });

  it.each([
    null,
    'P1',
    { name: null },
    { name: {} },
    { name: { conditions: [null] } },
    { name: { values: 'P1' } },
  ])('shows every row for damaged filters bound or restored: %j', async (damaged) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.filters.set(damaged as unknown as WjGridFilters));
    expect(rowCount()).toBe('21');

    host.api!.setState({ filters: damaged as unknown as WjGridFilters });
    await settle();
    expect(rowCount()).toBe('21');
    expect(host.filters()).toEqual({});
    warn.mockRestore();
  });

  it('filters by a hidden column, and not by one that is not filterable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => {
      h.columns.update(([name, ...others]) => [...others, { ...name, visible: false }]);
      h.filters.set({ name: { values: ['P3'] }, city: { values: ['C4'] }, gone: { values: [] } });
    });
    expect(names()).toEqual(['3']);
    expect(host.filters()).toHaveProperty('gone');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"city" has a filter but is not'));
    warn.mockRestore();
  });

  it('warns of a condition that does not fit its column, and ignores it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) =>
      h.filters.set({ age: { conditions: [{ operator: 'contains', value: '1' }] } }),
    );
    expect(rowCount()).toBe('21');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"contains" condition on the number'),
    );
    warn.mockRestore();
  });

  it('gives the paginator the rows that pass, and stays on a page that exists', async () => {
    await setUp((h) => {
      h.paged.set(true);
      h.pageIndex.set(3);
    });
    expect(names()[0]).toBe('P15');

    await filterBy({ age: { conditions: [{ operator: 'lessThan', value: 7 }] } });
    expect(names()).toEqual(['P5', 'P6']);
  });

  it('moves focus from a row that goes to one that stays', async () => {
    await setUp();
    cell(4, 0).focus();
    await press('{ArrowDown}');
    expect(active().textContent).toContain('P3');

    await filterBy(OVER_16);
    expect(names()).toEqual(['P17', 'P18', 'P19']);
    expect(names()).toContain(active().textContent?.trim());
  });

  it('leaves the pinned rows as they are while a row is left', async () => {
    await setUp((h) => {
      h.totals.set([{ id: -1, name: 'Total', age: 0, city: '' }]);
      h.filters.set(OVER_16);
    });
    expect(gridElement().textContent).toContain('Total');
  });

  it('shows the empty content of the app when no row passes', async () => {
    await setUp((h) => h.filters.set({ name: { values: [] } }));
    expect(names()).toEqual([]);
    expect(gridElement().textContent).toContain('Nobody');
  });

  it('says in the cards that the filters, not the data, leave no row', async () => {
    await setUp((h) => {
      h.cardBelow.set(100);
      h.filters.set({ name: { values: [] } });
    });
    const label = (): string | null | undefined =>
      gridElement().querySelector('[role=gridcell]')?.getAttribute('aria-label');
    expect(label()).toBe('No rows match the filters');

    host.rows.set([]);
    await settle();
    expect(label()).toBe('No rows');
  });

  it('saves and restores the filters with the state, without a stateChange', async () => {
    await setUp((h) => h.filters.set(OVER_16));
    const saved = JSON.parse(JSON.stringify(host.api!.getState())) as WjGridState;
    expect(saved.filters).toEqual(OVER_16);

    host.api!.setState({});
    await settle();
    expect(host.filters()).toEqual({});

    host.api!.setState(saved);
    await settle();
    expect(names()).toEqual(['P17', 'P18', 'P19']);
    expect(host.changes).toEqual([]);
  });

  it('closes the header menu with Escape after the application clears its filter (#746)', async () => {
    await setUp((h) => h.filters.set({ name: { values: ['P3'] } }));
    await focusHeader(0);
    await press('{Shift>}{F10}{/Shift}');
    item('Remove filter').focus();

    await filterBy({});
    expect(active().getAttribute('role')).toMatch(/^menuitem/);
    await press('{Escape}');
    expect(gridElement().querySelector('[role=menu]')).toBeNull();
    expect(active()).toBe(headerCell('Name'));
  });
});
