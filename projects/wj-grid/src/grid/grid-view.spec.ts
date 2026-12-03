import { signal } from '@angular/core';
import { HeaderPlan, NO_HEADER_PLAN, headerPlan } from '../core/logic/column-groups';
import type { ActiveCell } from '../core/logic/grid-navigation';
import { NO_PIN_LAYOUT, PinLayout, pinLayout } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import type { WjGridAlign, WjGridColumn } from '../core/model/wj-grid-column';
import type { WjGridColumnGroup } from '../core/model/wj-grid-column-group';
import type { WjGridSortDirection, WjGridSortKey } from '../core/model/wj-grid-sort';
import { GridView } from './grid-view';

type SortState = ReadonlyMap<string, { direction: WjGridSortDirection; position: number }>;

const COLUMNS: WjGridColumn<number>[] = [
  { id: 'name', header: 'Name', sortable: true },
  { id: 'age', header: 'Age', sortable: true, resizable: true, align: 'end' },
  { id: 'note', header: 'Note' },
];

/** Ten rows, rows 2 to 5 in view, the three columns shown, a menu on the sortable ones. */
function setUp() {
  const columns = signal<readonly WjGridColumn<number>[]>(COLUMNS);
  const resolve = (declared: readonly WjGridColumn<number>[]) =>
    declared.map(
      (source) =>
        ({
          id: source.id,
          header: source.header,
          align: (source.align ?? 'start') as WjGridAlign,
          source,
        }) as WjGridResolvedColumn<number>,
    );
  const resolved = signal(resolve(COLUMNS));
  const groups = signal<ReadonlyMap<string, WjGridColumnGroup>>(new Map());
  const range = signal({ first: 2, end: 6 });
  const active = signal<ActiveCell | null>(null);
  const sortKeys = signal<readonly WjGridSortKey[]>([]);
  const sortState = signal<SortState>(new Map());
  const menuOn = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const viewportHeight = signal(400);
  const plan = signal<HeaderPlan>(NO_HEADER_PLAN);
  const pins = signal<PinLayout>(NO_PIN_LAYOUT);
  const movingIds = signal<ReadonlySet<string>>(new Set());
  const view = new GridView<number>({
    columns,
    groups,
    resolved,
    items: signal(Array.from({ length: 10 }, (_, index) => index)),
    range,
    sortKeys,
    sortState,
    active,
    hasMenu: (column) => menuOn().has(column.id),
    hasGroupMenu: () => false,
    rowHeight: signal(2.5),
    rootFontSize: signal(16),
    viewportHeight,
    gridId: 'g',
    headerPlan: plan,
    pinLayout: pins,
    solvedWidths: signal([10, 6, 20]),
    movingIds,
  });
  const activate = (row: number) =>
    active.set({
      kind: 'cell',
      row,
      column: 0,
      rowKey: row - 1,
      columnId: 'name',
      mode: 'navigation',
    });
  return {
    view,
    columns,
    setColumns: (declared: readonly WjGridColumn<number>[]) => {
      columns.set(declared);
      resolved.set(resolve(declared));
    },
    groups,
    range,
    active,
    activate,
    sortKeys,
    sortState,
    menuOn,
    viewportHeight,
    plan,
    pins,
    movingIds,
  };
}

/** "Person" over Name and Age, a spacer over Note. */
function grouped(sides: Record<string, 'start' | 'none'> = {}) {
  return headerPlan({
    columns: COLUMNS.map((column) => ({
      id: column.id,
      columnGroup: column.id === 'note' ? undefined : 'person',
      side: sides[column.id] ?? 'none',
    })),
    groups: new Map([['person', { header: 'Person', parent: undefined }]]),
  });
}

describe('GridView', () => {
  describe('rendered', () => {
    it('holds the rows in view, each at its offset in rem', () => {
      const { view } = setUp();

      expect(view.rendered()).toEqual([
        { row: 2, index: 2, offset: 5 },
        { row: 3, index: 3, offset: 7.5 },
        { row: 4, index: 4, offset: 10 },
        { row: 5, index: 5, offset: 12.5 },
      ]);
    });

    it('keeps the active row first when it is above the rows in view', () => {
      const { view, activate } = setUp();

      activate(1);

      expect(view.rendered().map((row) => row.index)).toEqual([0, 2, 3, 4, 5]);
    });

    it('keeps the active row last when it is below the rows in view', () => {
      const { view, activate } = setUp();

      activate(9);

      expect(view.rendered().map((row) => row.index)).toEqual([2, 3, 4, 5, 8]);
    });

    it('adds nothing for an active header or a row inside the range', () => {
      const { view, activate } = setUp();

      activate(0);
      expect(view.rendered()).toHaveLength(4);
      activate(4);
      expect(view.rendered()).toHaveLength(4);
    });
  });

  describe('headers', () => {
    it('describes each header by the hints that apply to it', () => {
      const { view } = setUp();
      const headers = view.headers();

      expect(headers.get('name')?.describedBy).toBe('g-sort-hint g-menu-hint');
      expect(headers.get('age')?.describedBy).toBe('g-sort-hint g-resize-hint g-menu-hint');
      expect(headers.get('note')?.describedBy).toBeNull();
      expect(headers.get('note')?.menu).toBe(false);
    });

    it('maps the alignment to justify-content', () => {
      const { view } = setUp();

      expect(view.headers().get('name')?.justify).toBe('flex-start');
      expect(view.headers().get('age')?.justify).toBe('flex-end');
    });

    it('sets aria-sort on the primary key only, and positions with several keys', () => {
      const { view, sortKeys, sortState } = setUp();
      sortKeys.set([
        { columnId: 'age', direction: 'desc' },
        { columnId: 'name', direction: 'asc' },
      ]);
      sortState.set(
        new Map([
          ['age', { direction: 'desc', position: 1 }],
          ['name', { direction: 'asc', position: 2 }],
        ]),
      );
      const headers = view.headers();

      expect(headers.get('age')).toMatchObject({
        ariaSort: 'descending',
        sort: 'desc',
        sortPosition: 1,
      });
      expect(headers.get('name')).toMatchObject({ ariaSort: null, sort: 'asc', sortPosition: 2 });
      expect(headers.get('name')?.describedBy).toBe('g-sort-hint g-menu-hint g-sort-name');
    });

    it('shows no position with a single key', () => {
      const { view, sortKeys, sortState } = setUp();
      sortKeys.set([{ columnId: 'name', direction: 'asc' }]);
      sortState.set(new Map([['name', { direction: 'asc', position: 1 }]]));

      expect(view.headers().get('name')).toMatchObject({
        ariaSort: 'ascending',
        sortPosition: null,
      });
    });
  });

  describe('header height and pageRows', () => {
    it('raises the header row to 48 px when a header has a menu', () => {
      const { view } = setUp();

      expect(view.anyMenu()).toBe(true);
      expect(view.headerHeight()).toBe(3.0625);
      // (400 - 49) / 40 rows fit, minus one of context.
      expect(view.pageRows()).toBe(7);
    });

    it('has one header row, so the header block is as high as the header row', () => {
      const { view } = setUp();

      expect(view.headerRowCount()).toBe(1);
      expect(view.headerBlockHeight()).toBe(view.headerHeight());
    });

    it('raises the header row to 48 px when a group cell may have a toggle (#264)', () => {
      const { view, menuOn, columns } = setUp();

      menuOn.set(new Set());
      columns.set([...COLUMNS, { id: 'hours', header: 'Hours', showWhen: 'closed' }]);

      expect(view.anyCollapsible()).toBe(true);
      expect(view.headerHeight()).toBe(3.0625);
    });

    it('keeps the row height for the header row when no header has a menu', () => {
      const { view, menuOn } = setUp();

      menuOn.set(new Set());

      expect(view.anyMenu()).toBe(false);
      expect(view.headerHeight()).toBe(2.5);
      expect(view.pageRows()).toBe(8);
    });

    it('counts at least one row per page', () => {
      const { view, viewportHeight } = setUp();

      viewportHeight.set(0);

      expect(view.pageRows()).toBe(1);
    });
  });

  describe('group rows (#264)', () => {
    it('counts the group rows in the header rows and its height', () => {
      const { view, plan } = setUp();

      plan.set(grouped());

      expect(view.headerRowCount()).toBe(2);
      expect(view.headerBlockHeight()).toBe(2 * view.headerHeight());
    });

    it('gives each cell its column index, its span and the sum of its widths', () => {
      const { view, plan } = setUp();

      plan.set(grouped());

      expect(view.groupRows()).toEqual([
        [
          expect.objectContaining({
            kind: 'group',
            key: 'person#0',
            groupId: 'person',
            header: 'Person',
            expanded: null,
            moving: false,
            colIndex: 1,
            span: 2,
            width: 16,
            pin: null,
          }),
          expect.objectContaining({ kind: 'spacer', key: '-2', colIndex: 3, span: 1, width: 20 }),
        ],
      ]);
    });

    it('marks a group cell moving when every column it spans moves (#447)', () => {
      const { view, plan, movingIds } = setUp();
      plan.set(grouped());

      movingIds.set(new Set(['name']));
      const partly = view.groupRows()[0].map((cell) => cell.moving);
      movingIds.set(new Set(['name', 'age']));
      const whole = view.groupRows()[0].map((cell) => cell.moving);

      expect(partly).toEqual([false, false]);
      expect(whole).toEqual([true, false]);
    });

    it('sticks a fragment over stuck columns', () => {
      const { view, plan, pins } = setUp();
      const sides = new Map([
        ['name', 'start' as const],
        ['age', 'start' as const],
      ]);

      plan.set(grouped({ name: 'start', age: 'start' }));
      pins.set(
        pinLayout(
          [
            { id: 'name', width: 10 },
            { id: 'age', width: 6 },
            { id: 'note', width: 20 },
          ],
          sides,
          100,
        ),
      );

      expect(view.groupRows()[0][0]).toMatchObject({ pin: 'start', pinEdge: true, insetStart: 0 });
    });

    it('keys the active fragment, and none for a cell', () => {
      const { view, plan, active, activate } = setUp();

      plan.set(grouped());
      active.set({ kind: 'group', groupId: 'person', originColumnId: 'age', mode: 'navigation' });

      expect(view.activeFragmentKey()).toBe('person#0');
      expect(view.rendered()).toHaveLength(4);
      activate(1);
      expect(view.activeFragmentKey()).toBeNull();
    });
  });
});

describe('GridView header class and description (#451)', () => {
  const DESCRIBED: WjGridColumn<number>[] = [
    { id: 'name', header: 'Name', sortable: true, headerDescription: 'Full name' },
    { id: 'age', header: 'Age', headerCellClass: ['num', 'key'], headerDescription: 'Age' },
    { id: 'note', header: 'Note', headerDescription: '' },
  ];

  it('puts the description first in aria-describedby, before the hints', () => {
    const { view, setColumns } = setUp();

    setColumns(DESCRIBED);

    expect(view.headers().get('name')?.describedBy).toBe(
      'g-description-column-name g-sort-hint g-menu-hint',
    );
    expect(view.headers().get('note')?.describedBy).toBeNull();
  });

  it('ignores an empty description and one that repeats the header', () => {
    const { view, setColumns } = setUp();

    setColumns(DESCRIBED);

    expect(view.descriptions()).toEqual([{ id: 'g-description-column-name', text: 'Full name' }]);
    expect(view.headers().get('age')?.describedBy).toBe('g-menu-hint');
  });

  it('passes the class through, and null when unset', () => {
    const { view, setColumns } = setUp();

    setColumns(DESCRIBED);

    expect(view.headers().get('age')?.className).toEqual(['num', 'key']);
    expect(view.headers().get('name')?.className).toBeNull();
  });

  it('says what a header tooltip shows, and nothing for a data cell', () => {
    const { view, setColumns } = setUp();
    setColumns(DESCRIBED);
    const cell = document.createElement('div');
    cell.dataset['row'] = '0';
    cell.dataset['col'] = '0';

    expect(view.tooltipTextOf(cell)).toEqual({ header: 'Name', description: 'Full name' });
    cell.dataset['col'] = '1';
    expect(view.tooltipTextOf(cell)).toEqual({ header: 'Age', description: null });
    cell.dataset['row'] = '3';
    expect(view.tooltipTextOf(cell)).toBeNull();
  });

  it('gives every fragment the group class and description, read first (#451)', () => {
    const { view, plan, groups } = setUp();
    groups.set(
      new Map([
        [
          'person',
          { id: 'person', header: 'Person', headerCellClass: 'warm', headerDescription: 'Who' },
        ],
      ]),
    );

    plan.set(grouped({ name: 'start' }));

    const cells = view.groupRows()[0].filter((cell) => cell.kind === 'group');
    expect(cells).toHaveLength(2);
    for (const cell of cells) {
      expect(cell).toMatchObject({ className: 'warm', description: 'Who' });
      expect(cell.describedBy?.split(' ')[0]).toBe('g-description-group-person');
    }
    expect(view.descriptions()).toEqual([{ id: 'g-description-group-person', text: 'Who' }]);
  });

  it('says what a group cell tooltip shows, by fragment key (#451)', () => {
    const { view, plan, groups } = setUp();
    groups.set(new Map([['person', { id: 'person', header: 'Person', headerDescription: 'Who' }]]));
    plan.set(grouped());
    const cell = document.createElement('div');
    cell.dataset['wjGridGroup'] = 'person#0';

    expect(view.tooltipTextOf(cell)).toEqual({ header: 'Person', description: 'Who' });
    cell.dataset['wjGridGroup'] = 'gone#0';
    expect(view.tooltipTextOf(cell)).toBeNull();
  });
});
