import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridCombinedFilter,
  type WjGridFilters,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { gridPortsOf } from '../core/services/grid-ports';
import { announcement, elapse, fakeDelays, gridElement, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* A filter across columns on a real grid (#787): with the other filters, groups and the state. */

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="50"
      [style.width.rem]="50"
      [cardBelow]="cardBelow()"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [rowFilter]="rowFilter()"
      [rowId]="rowId"
      [rows]="rows"
      [(combinedFilter)]="combinedFilter"
      [(filters)]="filters"
      [(quickFilter)]="search"
      (apiReady)="api = $event"
      (stateChange)="changes.push($event)"
    >
      <p wjGridEmpty>Nobody</p>
    </wj-grid>
  `,
})
class CombinedHost {
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  /** Each name read as text, by a filter or to be drawn. */
  readonly namesRead: unknown[] = [];
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      filterable: true,
      format: (value) => {
        this.namesRead.push(value);
        return String(value);
      },
    },
    {
      id: 'age',
      header: 'Age',
      field: 'age',
      type: 'number',
      filterable: true,
      aggregate: 'sum',
    },
    {
      id: 'half',
      header: 'Half',
      value: ({ age }) => (age < 10 ? 'Low' : 'High'),
      groupable: true,
    },
    { id: 'city', header: 'City', field: 'city' },
  ]);
  readonly rows = people(20);
  readonly rowId = (row: Person): number => row.id;
  readonly groupBy = signal<readonly string[]>([]);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly rowFilter = signal<((row: Person) => boolean) | undefined>(undefined);
  readonly filters = signal<WjGridFilters>({});
  readonly search = signal('');
  readonly combinedFilter = signal<WjGridCombinedFilter | null>(null);
  readonly changes: WjGridState[] = [];
  api!: WjGridApi<Person>;
}

const YOUNG = { columnId: 'age', operator: 'lessThan', value: 3 } as const;
const NAMED_18 = { columnId: 'name', operator: 'endsWith', value: '18' } as const;
const YOUNG_OR_18: WjGridCombinedFilter = { join: 'or', items: [YOUNG, NAMED_18] };

let host: CombinedHost;

async function setUp(configure: (h: CombinedHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(CombinedHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function filterBy(filter: WjGridCombinedFilter | null): Promise<void> {
  host.combinedFilter.set(filter);
  await settle();
}

/** The first cell of each data row, in order. */
function names(): string[] {
  return [...gridElement().querySelectorAll<HTMLElement>('.sizer > [role=row]')]
    .sort((a, b) => Number(a.ariaRowIndex) - Number(b.ariaRowIndex))
    .map((row) => row.querySelector('[role=gridcell], [role=rowheader]')!.textContent!.trim());
}

describe('WjGrid: a filter across columns', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('shows the rows that pass any of its conditions, and all of them again without', async () => {
    await setUp((h) => h.combinedFilter.set(YOUNG_OR_18));
    expect(names()).toEqual(['P0', 'P1', 'P2', 'P18']);

    await filterBy({ join: 'and', items: [NAMED_18, { join: 'or', items: [YOUNG, NAMED_18] }] });
    expect(names()).toEqual(['P18']);

    await filterBy(null);
    expect(names()).toHaveLength(20);
    expect(warn).not.toHaveBeenCalled();
  });

  it('narrows together with the filter of the app, those of the columns and the search', async () => {
    await setUp((h) => {
      h.combinedFilter.set(YOUNG_OR_18);
      h.rowFilter.set(({ id }) => id !== 0);
      h.filters.set({ age: { conditions: [{ operator: 'greaterThan', value: 1 }] } });
    });
    expect(names()).toEqual(['P2', 'P18']);

    host.search.set('p1');
    await settle();
    expect(names()).toEqual(['P18']);
    expect(host.combinedFilter()).toBe(YOUNG_OR_18);
  });

  it('does not filter again for an equal filter, nor for a condition not finished yet', async () => {
    const byName = { columnId: 'name', operator: 'contains', value: 'p1' } as const;
    await setUp((h) => h.combinedFilter.set({ join: 'and', items: [byName] }));
    expect(names()).toHaveLength(11);

    host.namesRead.length = 0;
    await filterBy({ join: 'and', items: [{ ...byName }] });
    await filterBy({ join: 'or', items: [byName, { ...byName, value: '' }] });
    expect(names()).toHaveLength(11);
    // A row left out is read only to be filtered.
    expect(host.namesRead).not.toContain('P2');
  });

  it('filters by a hidden column', async () => {
    await setUp((h) => {
      h.columns.update(([name, ...others]) => [...others, { ...name, visible: false }]);
      h.combinedFilter.set(YOUNG_OR_18);
    });
    expect(names()).toEqual(['0', '1', '2', '18']);
  });

  it('counts and adds only the rows that pass it in the groups', async () => {
    await setUp((h) => {
      h.groupBy.set(['half']);
      h.combinedFilter.set(YOUNG_OR_18);
    });
    expect(names()).toEqual(['High (1)', 'P18', 'Low (3)', 'P0', 'P1', 'P2']);
    const low = [...gridElement().querySelectorAll('.sizer > [role=row]')][2];
    const total = low.querySelector('[role=gridcell]:nth-child(2)');
    expect(total?.textContent?.trim()).toBe('3');
  });

  it('says that the filters, not the data, leave no row', async () => {
    await setUp((h) => {
      h.cardBelow.set(100);
      h.combinedFilter.set({ join: 'and', items: [{ columnId: 'name', values: [] }] });
    });
    expect(gridElement().textContent).toContain('Nobody');
    const message = gridElement().querySelector('[role=gridcell]');
    expect(message?.getAttribute('aria-label')).toBe('No rows match the filters');
  });

  it('is saved and restored with the state, without a stateChange', async () => {
    await setUp((h) => h.combinedFilter.set(YOUNG_OR_18));
    const saved = JSON.parse(JSON.stringify(host.api.getState())) as WjGridState;
    expect(saved.combinedFilter).toEqual(YOUNG_OR_18);

    host.api.setState({});
    await settle();
    expect(host.combinedFilter()).toBeNull();
    expect(host.api.getState().combinedFilter).toBeNull();

    host.api.setState(saved);
    await settle();
    expect(names()).toEqual(['P0', 'P1', 'P2', 'P18']);
    expect(host.changes).toEqual([]);
  });

  it.each(['P1', [], {}, { join: 'or' }, { join: 'or', items: [null, { columnId: 'name' }] }])(
    'shows every row for a damaged filter bound or restored: %j',
    async (damaged) => {
      const filter = damaged as unknown as WjGridCombinedFilter;
      await setUp((h) => h.combinedFilter.set(filter));
      expect(names()).toHaveLength(20);

      host.api.setState({ combinedFilter: filter });
      await settle();
      expect(names()).toHaveLength(20);
    },
  );
});

describe('WjGrid: "Clear all filters" beside a filter across columns (#787, D14)', () => {
  const NAMED_P: WjGridFilters = {
    name: { conditions: [{ operator: 'contains', value: 'P' }] },
  };

  async function clearAll(): Promise<void> {
    fakeDelays();
    gridPortsOf(host.grid())!.panel.removeAllFilters();
    await elapse();
  }

  it('leaves it, and says that only those of the columns went', async () => {
    await setUp((h) => {
      h.combinedFilter.set(YOUNG_OR_18);
      h.filters.set(NAMED_P);
    });
    await clearAll();
    expect(host.filters()).toEqual({});
    expect(host.combinedFilter()).toEqual(YOUNG_OR_18);
    expect(announcement()).toBe('Column filters removed. 4 of 20 rows');
  });

  it('says "all" when the one across columns has no effect', async () => {
    await setUp((h) => {
      h.combinedFilter.set({ join: 'and', items: [{ ...YOUNG, columnId: 'gone' }] });
      h.filters.set(NAMED_P);
    });
    await clearAll();
    expect(announcement()).toBe('All filters removed. 20 rows');
  });
});

describe('WjGrid: warnings of a filter across columns', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  const said = (): string[] => warn.mock.calls.map(([message]: unknown[]) => String(message));

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('warns once of a column that is not filterable, and never of one that is not there', async () => {
    const onCity = { columnId: 'city', values: ['C4'] };
    const onGone = { columnId: 'gone', values: [] };
    await setUp((h) => h.combinedFilter.set({ join: 'and', items: [YOUNG, onCity, onGone] }));
    expect(names()).toEqual(['P0', 'P1', 'P2']);
    await filterBy({ join: 'or', items: [{ join: 'and', items: [onCity, onGone] }] });
    expect(names()).toHaveLength(20);
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain('"city", which is not filterable');
  });

  it('warns of a condition that does not fit its column, also after a column filter did', async () => {
    const wrong = { operator: 'contains', value: '1' } as const;
    await setUp((h) => {
      h.filters.set({ age: { conditions: [wrong] } });
      h.combinedFilter.set({ join: 'and', items: [{ columnId: 'age', ...wrong }] });
    });
    expect(names()).toHaveLength(20);
    expect(said()).toHaveLength(2);
    expect(said().filter((text) => text.includes('combinedFilter'))).toHaveLength(1);
  });

  it('warns of a group below the tenth level, and leaves it out', async () => {
    const deep = (levels: number): WjGridCombinedFilter =>
      levels === 1
        ? { join: 'and', items: [YOUNG] }
        : { join: 'and', items: [NAMED_18, deep(levels - 1)] };
    await setUp((h) => h.combinedFilter.set(deep(10)));
    expect(names()).toEqual([]);
    expect(said()).toEqual([]);

    await filterBy(deep(11));
    expect(names()).toEqual(['P18']);
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain('10 levels');
  });

  it('warns of the depth also after a column called "depth"', async () => {
    const onDepth = { columnId: 'depth', operator: 'blank' } as const;
    const deep = (levels: number): WjGridCombinedFilter => ({
      join: 'and',
      items: [levels === 1 ? YOUNG : deep(levels - 1)],
    });
    await setUp((h) => {
      h.columns.update((columns) => [...columns, { id: 'depth', header: 'Depth', value: () => 1 }]);
      h.combinedFilter.set({ join: 'and', items: [onDepth, deep(10)] });
    });
    expect(said()).toHaveLength(2);
  });
});
