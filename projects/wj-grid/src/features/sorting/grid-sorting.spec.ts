import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../../core/i18n/wj-grid-intl';
import type { ActiveCell } from '../../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { WjGridSortKey, effectiveKeys } from '../../core/model/wj-grid-sort';
import type { GridAnnouncer } from '../../core/services/grid-announcer';
import { GridSorting } from './grid-sorting';

const HEADERS: Record<string, string> = { name: 'Name', age: 'Age', note: 'Note' };

/** Two sortable columns and one that is not; the active cell on the first header. */
function setUp(sortKeys: WjGridSortKey[] = []) {
  const sort = signal<readonly WjGridSortKey[]>(sortKeys);
  const sortableIds = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const active = signal<ActiveCell | null>({
    row: 0,
    col: 0,
    rowKey: null,
    columnId: 'name',
    mode: 'navigation',
  });
  const resolved = signal(
    ['name', 'age', 'note'].map(
      (id) => ({ id, source: { sortable: id !== 'note' } }) as WjGridResolvedColumn<unknown>,
    ),
  );
  const keys = computed(() => effectiveKeys(sort(), (id) => sortableIds().has(id)));
  const announcer = { announce: vi.fn(), announceLater: vi.fn() };
  const sorting = new GridSorting(sort, {
    resolved,
    sortableIds,
    headerOf: (id) => HEADERS[id] ?? id,
    sortKeys: keys,
    sortState: computed(
      () =>
        new Map(keys().map((k, i) => [k.columnId, { direction: k.direction, position: i + 1 }])),
    ),
    intl: TestBed.inject(WjGridIntl),
    announcer: announcer as unknown as GridAnnouncer,
    active,
  });
  const enter = (init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
  return { sorting, sort, active, announcer, enter };
}

describe('GridSorting', () => {
  describe('onKey', () => {
    it('Enter on a sortable header sorts and stops, with the default prevented', () => {
      const { sorting, sort, enter } = setUp();
      const event = enter();

      expect(sorting.onKey(event)).toBe('stop');
      expect(sort()).toEqual([{ columnId: 'name', direction: 'asc' }]);
      expect(event.defaultPrevented).toBe(true);
    });

    it('Shift+Enter adds a key', () => {
      const { sorting, sort, enter } = setUp([{ columnId: 'age', direction: 'asc' }]);

      sorting.onKey(enter({ shiftKey: true }));

      expect(sort()).toEqual([
        { columnId: 'age', direction: 'asc' },
        { columnId: 'name', direction: 'asc' },
      ]);
    });

    it('a held Enter sorts once but still takes the key', () => {
      const { sorting, sort, enter } = setUp();
      const event = enter({ repeat: true });

      expect(sorting.onKey(event)).toBe('stop');
      expect(sort()).toEqual([]);
      expect(event.defaultPrevented).toBe(true);
    });

    it('passes Ctrl+Enter, other keys, body cells and headers that do not sort', () => {
      const { sorting, sort, active, enter } = setUp();

      expect(sorting.onKey(enter({ ctrlKey: true }))).toBe('pass');
      expect(sorting.onKey(enter({ key: 'F2' }))).toBe('pass');
      active.set({ row: 1, col: 0, rowKey: 'a', columnId: 'name', mode: 'navigation' });
      expect(sorting.onKey(enter())).toBe('pass');
      active.set({ row: 0, col: 2, rowKey: null, columnId: 'note', mode: 'navigation' });
      expect(sorting.onKey(enter())).toBe('pass');
      expect(sort()).toEqual([]);
    });
  });

  it('sortFromHeader reverses the only key and announces the sort at once', () => {
    const { sorting, sort, announcer } = setUp([{ columnId: 'name', direction: 'asc' }]);

    sorting.sortFromHeader('name', false);

    expect(sort()).toEqual([{ columnId: 'name', direction: 'desc' }]);
    expect(announcer.announce).toHaveBeenCalledWith('Sorted by Name, descending');
  });

  describe('sortFromMenu', () => {
    it('applies the command and announces after focus is back on the header', () => {
      const { sorting, sort, announcer } = setUp();

      sorting.sortFromMenu('age', 'desc');

      expect(sort()).toEqual([{ columnId: 'age', direction: 'desc' }]);
      const text = announcer.announceLater.mock.calls[0][0] as () => string;
      expect(text()).toBe('Sorted by Age, descending');
    });

    it('a checked direction changes nothing and announces nothing', () => {
      const { sorting, sort, announcer } = setUp([{ columnId: 'age', direction: 'desc' }]);
      const before = sort();

      sorting.sortFromMenu('age', 'desc');

      expect(sort()).toBe(before);
      expect(announcer.announceLater).not.toHaveBeenCalled();
    });
  });

  it('sortSentence names every key in order, or says the grid is not sorted', () => {
    const { sorting, sort } = setUp([
      { columnId: 'name', direction: 'asc' },
      { columnId: 'age', direction: 'desc' },
    ]);

    expect(sorting.sortSentence()).toBe('Sorted by Name, ascending, then by Age, descending');
    sort.set([]);
    expect(sorting.sortSentence()).toBe('Not sorted');
  });
});
