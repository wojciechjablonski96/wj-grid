import { signal } from '@angular/core';
import type { ActiveCell } from '../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import type { WjGridAlign, WjGridColumn } from '../core/model/wj-grid-column';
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
  const columns = signal(COLUMNS);
  const resolved = signal(
    COLUMNS.map(
      (source) =>
        ({
          id: source.id,
          align: (source.align ?? 'start') as WjGridAlign,
          source,
        }) as WjGridResolvedColumn<number>,
    ),
  );
  const range = signal({ first: 2, end: 6 });
  const active = signal<ActiveCell | null>(null);
  const sortKeys = signal<readonly WjGridSortKey[]>([]);
  const sortState = signal<SortState>(new Map());
  const menuOn = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const viewportHeight = signal(400);
  const view = new GridView<number>({
    columns,
    resolved,
    items: signal(Array.from({ length: 10 }, (_, index) => index)),
    range,
    sortKeys,
    sortState,
    active,
    hasMenu: (column) => menuOn().has(column.id),
    rowHeight: signal(2.5),
    rootFontSize: signal(16),
    viewportHeight,
    gridId: 'g',
  });
  const activate = (row: number) =>
    active.set({ row, column: 0, rowKey: row - 1, columnId: 'name', mode: 'navigation' });
  return { view, range, activate, sortKeys, sortState, menuOn, viewportHeight };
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
});
