import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridSortKey,
  WjGridState,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  chooserButton,
  focusHeader,
  gridElement,
  headerCell,
  headers,
  inMoveMode,
  inResizeMode,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * Grid state save and restore on a real grid (#266, CUJ 1 to 4): initialState on the first paint,
 * one stateChange per user action, setState during resize and move mode, broken saved data.
 */

const T = WJ_GRID_EN.texts;

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width.rem]="50"
      [columns]="columns"
      [rows]="rows"
      [rowId]="rowId"
      [reorderColumns]="true"
      [initialState]="initialState()"
      [(sort)]="sort"
      [(widths)]="widths"
      [(order)]="order"
      (stateChange)="changes.push($event)"
      (apiReady)="api = $event"
    />
  `,
})
class StateHost {
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, resizable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
    { id: 'city', header: 'City', field: 'city' },
  ];
  readonly rows = people(20);
  readonly rowId = (row: Person): number => row.id;
  readonly initialState = signal<WjGridState | undefined>(undefined);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly order = signal<readonly string[]>([]);
  readonly changes: WjGridState[] = [];
  api: WjGridApi<Person> | undefined;
}

let fixture: ComponentFixture<StateHost>;
let host: StateHost;

async function setUp(configure: (h: StateHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(StateHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function remWidth(name: string): number {
  const rootFont = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return headerCell(name).getBoundingClientRect().width / rootFont;
}

const AGE_ASC: WjGridSortKey = { columnId: 'age', direction: 'asc' };

describe('WjGrid state: initialState (CUJ 1)', () => {
  it('shows the saved view on the first paint and writes the models, without stateChange', async () => {
    await setUp((h) =>
      h.initialState.set({ sort: [{ columnId: 'age', direction: 'desc' }], widths: { name: 8 } }),
    );
    expect(host.sort()).toEqual([{ columnId: 'age', direction: 'desc' }]);
    expect(host.widths()).toEqual({ name: 8 });
    expect(remWidth('Name')).toBeCloseTo(8, 1);
    expect(gridElement().querySelector('[role=gridcell]')?.textContent).toContain('P19');
    expect(host.changes).toEqual([]);
  });

  it('warns and ignores a later initialState', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.initialState.set({ widths: { name: 8 } }));
    host.initialState.set({ widths: { name: 12 } });
    await settle();
    expect(host.widths()).toEqual({ name: 8 });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('initialState is read once'));
    warn.mockRestore();
  });
});

describe('WjGrid state: stateChange', () => {
  it('emits the whole state once per sort from the header', async () => {
    await setUp();
    await userEvent.click(headerCell('Age'));
    await settle();
    expect(host.changes).toHaveLength(1);
    expect(host.changes[0]).toEqual({
      sort: [AGE_ASC],
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      widths: {},
      order: [],
      visibility: {},
      pinning: {},
      openColumnGroups: {},
      groupBy: [],
      pivot: null,
      openRowGroups: {},
      calculatedColumns: [],
    });
  });

  it('emits once for Reset columns, however many models it clears', async () => {
    await setUp();
    host.api!.setState({ order: ['age', 'name', 'id', 'city'], visibility: { id: false } });
    host.api!.openColumnChooser();
    await settle();
    await userEvent.click(chooserButton(T.chooserReset));
    await settle();
    expect(host.changes).toHaveLength(1);
    expect(host.changes[0].order).toEqual([]);
    expect(host.changes[0].visibility).toEqual({});
  });

  it('does not emit for setState or for the bound models', async () => {
    await setUp();
    host.api!.setState({ sort: [AGE_ASC] });
    host.widths.set({ name: 9 });
    await settle();
    expect(host.changes).toEqual([]);
  });
});

describe('WjGrid state: getState and setState (CUJ 2)', () => {
  it('getState returns every model', async () => {
    await setUp((h) => h.sort.set([AGE_ASC]));
    expect(host.api!.getState()).toEqual({
      sort: [AGE_ASC],
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      widths: {},
      order: [],
      visibility: {},
      pinning: {},
      openColumnGroups: {},
      groupBy: [],
      pivot: null,
      openRowGroups: {},
      calculatedColumns: [],
    });
  });

  it('setState replaces the whole view: absent fields are emptied', async () => {
    await setUp((h) => {
      h.widths.set({ name: 8 });
      h.order.set(['age', 'name', 'id', 'city']);
    });
    host.api!.setState({ sort: [AGE_ASC], visibility: { id: false } });
    await settle();
    expect(host.sort()).toEqual([AGE_ASC]);
    expect(host.widths()).toEqual({});
    expect(host.order()).toEqual([]);
    expect(headers()).toEqual(['Name', 'Age', 'City']);
  });

  it('a restored state round-trips through JSON', async () => {
    await setUp((h) => h.widths.set({ name: 8 }));
    const saved = JSON.stringify(host.api!.getState());
    host.api!.setState({});
    await settle();
    host.api!.setState(JSON.parse(saved) as WjGridState);
    await settle();
    expect(host.widths()).toEqual({ name: 8 });
  });

  it('does nothing after destroy', async () => {
    await setUp();
    const api = host.api!;
    fixture.destroy();
    expect(() => api.setState({ sort: [AGE_ASC] })).not.toThrow();
    expect(host.sort()).toEqual([]);
  });
});

describe('WjGrid state: a restore during a gesture (CUJ 3)', () => {
  it('cancels resize mode without a write; focus stays and arrows move it', async () => {
    await setUp();
    await focusHeader(0);
    await press('{Control>}{Enter}{/Control}');
    expect(inResizeMode()).toBe(true);
    host.api!.setState({ widths: { name: 9 } });
    await settle();
    expect(inResizeMode()).toBe(false);
    expect(host.widths()).toEqual({ name: 9 });
    expect(active()).toBe(headerCell('Name'));
    expect(host.changes).toEqual([]);
    await press('{ArrowRight}');
    expect(active()).toBe(headerCell('Age'));
    expect(host.widths()).toEqual({ name: 9 });
  });

  it('cancels move mode without a write', async () => {
    await setUp();
    await focusHeader(1);
    await press('{Alt>}{ArrowDown}{/Alt}');
    await userEvent.click(item(T.menuMove));
    await settle();
    expect(inMoveMode()).toBe(true);
    host.api!.setState({ sort: [AGE_ASC] });
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(host.order()).toEqual([]);
    expect(active()).toBe(headerCell('Age'));
    await press('{ArrowLeft}');
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(active()).toBe(headerCell('Name'));
  });
});

describe('WjGrid state: broken saved data (CUJ 4)', () => {
  it('drops the malformed entries, warns, and shows the rest', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) =>
      h.initialState.set({
        sort: [AGE_ASC],
        filters: {},
        quickFilter: '',
        widths: { name: '12', age: 6 },
        pinning: { age: 'left' },
      } as unknown as WjGridState),
    );
    expect(host.sort()).toEqual([AGE_ASC]);
    expect(host.widths()).toEqual({ age: 6 });
    expect(host.api!.getState().pinning).toEqual({});
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('widths.name'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('pinning.age'));
    warn.mockRestore();
  });
});
