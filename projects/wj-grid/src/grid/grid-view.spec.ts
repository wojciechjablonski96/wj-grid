import { computed, signal } from '@angular/core';
import { HeaderPlan, NO_HEADER_PLAN, headerPlan } from '../core/logic/column-groups';
import { type ActiveCell, cellFocusAt } from '../core/logic/grid-navigation';
import { NO_PIN_LAYOUT, PinLayout, pinLayout } from '../core/logic/pin-layout';
import { fixedOffsets, pageTarget, runningOffsets } from '../core/logic/row-offsets';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { RowCounts } from '../core/logic/row-sections';
import type { WjGridLayout } from '../core/model/wj-grid-layout';
import type { WjGridAlign } from '../core/model/wj-grid-column-base';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type { WjGridSortDirection, WjGridSortKey } from '../core/model/wj-grid-sort';
import { type BodyState, GridView } from './grid-view';
import type { RowLayoutMode } from './row-layout';

type SortState = ReadonlyMap<string, { direction: WjGridSortDirection; position: number }>;

const ROW = 2.5;

/**
 * Where ten rows sit, rows 2 to 5 in view: all of the base height, or of the given `heights`.
 * A stub of `RowLayout`, so the range stays the one set, with no overscan.
 */
function placement(heights?: readonly number[]) {
  const offsets = heights ? runningOffsets(heights) : fixedOffsets(10, ROW);
  const range = signal({ first: 2, end: 6 });
  return {
    range,
    layout: {
      mode: signal<RowLayoutMode>(heights ? 'given' : 'fixed'),
      range,
      total: signal(offsets.offsetOf(offsets.count)),
      offsetOf: (index: number) => offsets.offsetOf(index),
      heightOf: (index: number) => offsets.offsetOf(index + 1) - offsets.offsetOf(index),
      minHeightOf: () => ROW,
      pageTarget: (row: number, direction: 1 | -1, page: number) =>
        pageTarget(offsets, row, direction, page, ROW),
    },
  };
}

const COLUMNS: WjGridColumn<number>[] = [
  { id: 'name', header: 'Name', sortable: true },
  { id: 'age', header: 'Age', sortable: true, resizable: true, align: 'end' },
  { id: 'note', header: 'Note' },
];

/** Ten rows, rows 2 to 5 in view, the three columns shown, a menu on the sortable ones. */
function setUp(heights?: readonly number[]) {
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
  const { range, layout } = placement(heights);
  const filterRow = signal(false);
  const active = signal<ActiveCell | null>(null);
  const sortKeys = signal<readonly WjGridSortKey[]>([]);
  const sortState = signal<SortState>(new Map());
  const menuOn = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const layoutInput = signal<WjGridLayout>('table');
  const viewportHeight = signal(25);
  const growWithRows = signal(false);
  const stuckGroups = signal(0);
  const measuredHeaderBlock = signal(0);
  const measuredTopRows = signal(0);
  const measuredBottomRows = signal(0);
  const state = signal<BodyState>('rows');
  const plan = signal<HeaderPlan>(NO_HEADER_PLAN);
  const pins = signal<PinLayout>(NO_PIN_LAYOUT);
  const movingIds = signal<ReadonlySet<string>>(new Set());
  const counts = signal<RowCounts>({ top: 0, data: 10, bottom: 0 });
  const keys = Array.from({ length: 10 }, (_, index) => index);
  const view = new GridView<number>({
    stuckGroups,
    filterRow,
    columns,
    groups,
    resolved,
    items: signal(Array.from({ length: 10 }, (_, index) => index)),
    rowLayout: layout,
    sortKeys,
    sortState,
    filterWords: signal<ReadonlyMap<string, string>>(new Map()),
    texts: signal(WJ_GRID_EN.texts),
    active,
    hasMenu: (column) => menuOn().has(column.id),
    hasGroupMenu: () => false,
    layout: layoutInput,
    baseRowHeight: signal(ROW),
    rowBase: computed(() => (layoutInput() === 'cards' ? 3 : ROW)),
    viewportHeight,
    growWithRows,
    measuredHeaderBlock,
    measuredTopRows,
    measuredBottomRows,
    state,
    gridId: 'g',
    headerPlan: plan,
    pinLayout: pins,
    solvedWidths: signal([10, 6, 20]),
    movingIds,
    counts,
  });
  const activate = (row: number) =>
    active.set(
      cellFocusAt(
        row,
        0,
        { top: [], data: keys, bottom: [] },
        ['name', 'age', 'note'],
        'navigation',
      ),
    );
  return {
    view,
    filterRow,
    stuckGroups,
    mode: layout.mode,
    layoutInput,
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
    growWithRows,
    measuredHeaderBlock,
    measuredTopRows,
    measuredBottomRows,
    state,
    plan,
    pins,
    movingIds,
    counts,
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
    it('holds the rows in view, each moved to its offset in rem', () => {
      const { view } = setUp();

      expect(view.rendered()).toEqual(
        [5, 7.5, 10, 12.5].map((offset, at) => ({
          row: at + 2,
          index: at + 2,
          logicalRow: at + 3,
          offset,
          transform: `translateY(${offset}rem)`,
          height: null,
          minHeight: null,
          detached: false,
          detailTransform: null,
        })),
      );
      expect(view.bodyPadding()).toBeNull();
    });

    it('lets rows of given heights follow one another, below the rows above them (#268)', () => {
      const { view } = setUp([2.5, 2.5, 2.5, 5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5]);

      expect(view.rendered().map(({ transform, height }) => ({ transform, height }))).toEqual([
        { transform: null, height: 2.5 },
        { transform: null, height: 5 },
        { transform: null, height: 2.5 },
        { transform: null, height: 2.5 },
      ]);
      expect(view.bodyPadding()).toBe(5);
    });

    it('gives rows sized by their content a least height, not a height (#268, D6)', () => {
      const { view, mode } = setUp([2.5, 2.5, 2.5, 5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5]);
      mode.set('content');

      expect(view.rendered().map(({ height, minHeight }) => ({ height, minHeight }))).toEqual(
        Array.from({ length: 4 }, () => ({ height: null, minHeight: 2.5 })),
      );
    });

    it('keeps the active row out of view at its offset, out of the flow (#268)', () => {
      const { view, activate } = setUp([2.5, 2.5, 2.5, 5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5]);

      activate(10);

      expect(view.rendered().at(-1)).toEqual({
        row: 9,
        index: 9,
        logicalRow: 10,
        offset: 25,
        transform: 'translateY(25rem)',
        height: 2.5,
        minHeight: null,
        detached: true,
        detailTransform: 'translateY(27.5rem)',
      });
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

    it('numbers the data rows below the top rows (#270)', () => {
      const { view, counts } = setUp();

      counts.set({ top: 2, data: 10, bottom: 1 });

      expect(view.rendered().map((row) => row.logicalRow)).toEqual([5, 6, 7, 8]);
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

describe('GridView header height and pageTarget (#268, D11)', () => {
  it('raises the header row to 48 px when a header has a menu', () => {
    const { view } = setUp();

    expect(view.anyMenu()).toBe(true);
    expect(view.headerHeight()).toBe(3.0625);
    // (25 - 3.0625) / 2.5 rows fit, minus one of context: 7 rows down.
    expect(view.pageTarget(1, 1)).toBe(8);
  });

  it('takes the copies of group rows off a page (#285, D14)', () => {
    const { view, stuckGroups } = setUp();

    stuckGroups.set(2 * ROW);
    expect(view.pageTarget(1, 1)).toBe(6);
  });

  it('has one header row, so the header block is as high as the header row', () => {
    const { view } = setUp();

    expect(view.headerRowCount()).toBe(1);
    expect(view.headerBlockHeight()).toBe(view.headerHeight());
  });

  it('adds the filter row, which has a height of its own (#859, D2)', () => {
    const { view, plan, filterRow } = setUp();

    plan.set(grouped());
    filterRow.set(true);

    expect(view.rowsAboveBody()).toBe(3);
    expect(view.headerBlockHeight()).toBe(2 * view.headerHeight() + 2.5625);
  });

  it('keeps the height of the filter row when no header has a menu (#859, D2)', () => {
    const { view, menuOn, filterRow } = setUp();

    menuOn.set(new Set());
    filterRow.set(true);

    expect(view.headerBlockHeight()).toBe(ROW + 2.5625);
  });

  it('may have a toggle for a group that closes with the one around it (#888, D8)', () => {
    const { view, groups } = setUp();
    const inner: WjGridColumnGroup = { id: 'inner', header: 'Inner', showWhen: 'open' };

    groups.set(new Map([['inner', inner]]));
    expect(view.anyCollapsible()).toBe(false);

    groups.set(new Map([['inner', { ...inner, parent: 'outer' }]]));
    expect(view.anyCollapsible()).toBe(true);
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
    expect(view.pageTarget(1, 1)).toBe(9);
  });

  it('takes the measured header block when a label wraps, and pages below it (CUJ 4, D10)', () => {
    const { view, measuredHeaderBlock } = setUp();

    // Shorter than one header row: the computed height stays.
    measuredHeaderBlock.set(2);
    expect(view.headerBlockHeight()).toBe(3.0625);

    // Two lines of label: (25 - 5.5) / 2.5 rows fit, minus one of context: 6 rows down.
    measuredHeaderBlock.set(5.5);
    expect(view.headerBlockHeight()).toBe(5.5);
    expect(view.pageTarget(1, 1)).toBe(7);
  });

  it('measures the body in view below the header block (#270)', () => {
    const { view, measuredHeaderBlock } = setUp();

    measuredHeaderBlock.set(5.5);

    expect(view.bodyInView()).toBe(19.5);
  });

  it('takes the pinned blocks off the body in view, at least one row each (#270, § 6)', () => {
    const { view, counts, measuredTopRows, measuredBottomRows } = setUp();
    counts.set({ top: 2, data: 10, bottom: 1 });

    expect(view.topRowsHeight()).toBe(5);
    expect(view.bottomRowsHeight()).toBe(2.5);
    expect(view.topBlockHeight()).toBe(3.0625 + 5);
    expect(view.bottomBlockHeight()).toBe(2.5);
    expect(view.bodyInView()).toBe(25 - 3.0625 - 5 - 2.5);

    // A wrapped total: the measured height.
    measuredBottomRows.set(4);
    measuredTopRows.set(1);
    expect(view.bottomBlockHeight()).toBe(4);
    expect(view.topRowsHeight()).toBe(5);
  });

  it('draws no pinned blocks outside the rows state (#270, D2)', () => {
    const { view, counts, measuredBottomRows, state } = setUp();
    counts.set({ top: 1, data: 10, bottom: 1 });
    measuredBottomRows.set(4);

    state.set('error');

    expect(view.topRowsHeight()).toBe(0);
    expect(view.bottomBlockHeight()).toBe(0);
    expect(view.topBlockHeight()).toBe(view.headerBlockHeight());
  });

  it('unsticks the bottom rows when the blocks leave less than a base row (#270, D11)', () => {
    const { view, counts, viewportHeight } = setUp();
    counts.set({ top: 2, data: 10, bottom: 1 });

    // The header block, two top rows, the bottom row and one data row: 3.0625 + 5 + 2.5 + 2.5.
    viewportHeight.set(13.0625);
    expect(view.bottomUnstuck()).toBe(false);
    expect(view.bottomBlockHeight()).toBe(2.5);

    viewportHeight.set(13);
    expect(view.bottomUnstuck()).toBe(true);
    expect(view.bottomBlockHeight()).toBe(0);
  });

  it('never unsticks without bottom rows, nor in a grid that grows with its rows', () => {
    const { view, counts, viewportHeight, growWithRows } = setUp();
    viewportHeight.set(4);
    expect(view.bottomUnstuck()).toBe(false);

    counts.set({ top: 0, data: 10, bottom: 1 });
    growWithRows.set(true);
    expect(view.bottomUnstuck()).toBe(false);
  });

  it('keeps the bottom rows stuck before the first measure of the host (D11)', () => {
    const { view, counts, viewportHeight } = setUp();
    counts.set({ top: 0, data: 10, bottom: 1 });
    viewportHeight.set(0);

    expect(view.bottomUnstuck()).toBe(false);
  });

  it('unsticks the top block when it leaves less than a base row (#605, D1, D2)', () => {
    const { view, counts, viewportHeight } = setUp();
    counts.set({ top: 2, data: 10, bottom: 1 });
    const block = 3.0625 + 5;

    viewportHeight.set(block + 2.5);
    expect(view.topUnstuck()).toBe(false);
    expect(view.bottomUnstuck()).toBe(true);
    expect(view.topBlockHeight()).toBe(block);
    expect(view.bodyStart()).toBe(0);
    expect(view.inStuckRow(0)).toBe(true);

    viewportHeight.set(block + 2.4375);
    expect(view.topUnstuck()).toBe(true);
    expect(view.bottomUnstuck()).toBe(true);
    expect(view.topBlockHeight()).toBe(0);
    expect(view.bodyStart()).toBe(block);
    expect(view.bodyInView()).toBe(viewportHeight());
    expect([0, 1, 2, 3, 13].map((row) => view.inStuckRow(row))).toEqual(Array(5).fill(false));
  });

  it('keeps the top block stuck before the first measure, and in a grid that grows (#605)', () => {
    const { view, viewportHeight, growWithRows } = setUp();
    viewportHeight.set(0);
    expect(view.topUnstuck()).toBe(false);

    viewportHeight.set(4);
    expect(view.topUnstuck()).toBe(true);
    growWithRows.set(true);
    expect(view.topUnstuck()).toBe(false);
    expect(view.bodyStart()).toBe(0);
  });

  it('says which logical rows stay in view as the data scroll (#270, D9)', () => {
    const { view, counts, viewportHeight, growWithRows } = setUp();
    counts.set({ top: 2, data: 10, bottom: 1 });
    const stuck = () => [0, 1, 2, 3, 12, 13].map((row) => view.inStuckRow(row));

    expect(stuck()).toEqual([true, true, true, false, false, true]);

    viewportHeight.set(13);
    expect(stuck()).toEqual([true, true, true, false, false, false]);

    growWithRows.set(true);
    expect(stuck()).toEqual([false, false, false, false, false, false]);
  });

  it('pages one base row in a host shorter than one row (#270)', () => {
    const { view, viewportHeight } = setUp();

    viewportHeight.set(2);

    expect(view.bodyInView()).toBeLessThan(2.5);
    expect(view.pageTarget(1, 1)).toBe(2);
  });

  it('pages within a pinned section, and from it into the data rows (#270)', () => {
    const { view, counts } = setUp();

    counts.set({ top: 2, data: 10, bottom: 1 });

    // The body in view is 25 - 3.0625 - 5 - 2.5 = 14.4375 rem, the pinned blocks off, and a page
    // one row less: from above the data it lands on data row 4, logical row 6; from below it, on
    // data row 7, logical row 9.
    expect(view.pageTarget(1, 1)).toBe(6);
    expect(view.pageTarget(13, -1)).toBe(9);
    expect(view.pageTarget(13, 1)).toBe(13);
    expect(view.pageTarget(1, -1)).toBe(1);
  });

  it('counts at least one row per page', () => {
    const { view, viewportHeight } = setUp();

    viewportHeight.set(0);

    expect(view.pageTarget(1, 1)).toBe(2);
    expect(view.pageTarget(3, -1)).toBe(2);
  });
});

describe('GridView header class and description (#451)', () => {
  const DESCRIBED: WjGridColumn<number>[] = [
    { id: 'name', header: 'Name', sortable: true, headerDescription: 'Full name' },
    {
      id: 'age',
      header: 'Age',
      headerCellClass: ['num', 'key'] as const,
      headerDescription: 'Age',
    },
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

  it('keeps a column id with a space in one id, the same on both sides (#548)', () => {
    const { view, setColumns } = setUp();

    setColumns([{ id: 'last name', header: 'Name', headerDescription: 'Family name' }]);

    const [description] = view.descriptions();
    expect(description.id).not.toMatch(/\s/);
    expect(view.headers().get('last name')?.describedBy?.split(' ')).toContain(description.id);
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

    expect(view.tooltipTextOf(cell)).toMatchObject({
      header: 'Name',
      description: 'Full name',
    });
    cell.dataset['col'] = '1';
    expect(view.tooltipTextOf(cell)).toEqual({
      header: 'Age',
      description: null,
      filter: null,
      isShortened: false,
    });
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

    expect(view.tooltipTextOf(cell)).toEqual({
      header: 'Person',
      description: 'Who',
      isShortened: false,
    });
    cell.dataset['wjGridGroup'] = 'gone#0';
    expect(view.tooltipTextOf(cell)).toBeNull();
  });
});

describe('GridView: the short header of a group (#888, D9)', () => {
  function shortened(group: Partial<WjGridColumnGroup>) {
    const { view, plan, groups } = setUp();
    groups.set(
      new Map([['person', { id: 'person', header: 'Person', shortHeader: 'P', ...group }]]),
    );
    plan.set(grouped());
    const cell = document.createElement('div');
    cell.dataset['wjGridGroup'] = 'person#0';
    return view.tooltipTextOf(cell);
  }

  it('is said to the tooltip, which then shows the whole header', () => {
    expect(shortened({})).toMatchObject({ header: 'Person', isShortened: true });
  });

  it('gives way to a label template', () => {
    const label = {} as NonNullable<WjGridColumnGroup['label']>;

    expect(shortened({ label })).toMatchObject({ isShortened: false });
  });
});

describe('GridView: cards (#328)', () => {
  function setUpCards() {
    const t = setUp();
    t.measuredHeaderBlock.set(6);
    t.layoutInput.set('cards');
    return t;
  }

  it('has no header rows, whatever the header measured as a table', () => {
    const { view } = setUpCards();
    expect(view.headerRowCount()).toBe(0);
    expect(view.headerBlockHeight()).toBe(0);
    expect(view.topBlockHeight()).toBe(0);
  });

  it('counts at least a card minimum per pinned row', () => {
    const { view, counts, measuredTopRows } = setUpCards();
    counts.set({ top: 2, data: 10, bottom: 1 });
    expect(view.topRowsHeight()).toBe(6);
    expect(view.bottomRowsHeight()).toBe(3);

    measuredTopRows.set(9);
    expect(view.topBlockHeight()).toBe(9);
  });

  it('unsticks the bottom rows when one more card does not fit (D6)', () => {
    const { view, counts, measuredBottomRows, viewportHeight } = setUpCards();
    counts.set({ top: 0, data: 10, bottom: 1 });
    measuredBottomRows.set(8);
    viewportHeight.set(11);
    expect(view.bottomUnstuck()).toBe(false);
    viewportHeight.set(10.9);
    expect(view.bottomUnstuck()).toBe(true);
  });
});
