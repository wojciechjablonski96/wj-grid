import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type { ActiveCell } from '../../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { WjGridSortKey, effectiveKeys } from '../../core/model/wj-grid-sort';
import { GridSorting } from './grid-sorting';

const HEADERS: Record<string, string> = { name: 'Name', age: 'Age', note: 'Note' };

/** Two sortable columns and one that is not; the active cell on the first header. */
function setUp(sortKeys: WjGridSortKey[] = [], maxSortKeys = Infinity) {
  const sort = signal<readonly WjGridSortKey[]>(sortKeys);
  const sortableIds = signal<ReadonlySet<string>>(new Set(['name', 'age']));
  const active = signal<ActiveCell | null>({
    kind: 'cell',
    row: 0,
    column: 0,
    rowKey: null,
    columnId: 'name',
    place: { section: 'header' },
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
    columnModel: { resolved, sortableIds, headerOf: (id) => HEADERS[id] ?? id },
    sortKeys: keys,
    maxSortKeys: signal(maxSortKeys),
    sortState: computed(
      () =>
        new Map(
          keys().map((key, index) => [
            key.columnId,
            { direction: key.direction, position: index + 1 },
          ]),
        ),
    ),
    intl: TestBed.inject(WjGridIntl),
    announcer,
    focus: { active },
  });
  const enter = (init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
  return { sorting, sort, active, announcer, enter };
}

describe('GridSorting', () => {
  it('sortBy sorts by one key or none, and announces each once (#606)', () => {
    const { sorting, sort, announcer } = setUp([
      { columnId: 'age', direction: 'asc' },
      { columnId: 'name', direction: 'asc' },
    ]);
    sorting.sortBy({ columnId: 'name', direction: 'desc' });
    expect(sort()).toEqual([{ columnId: 'name', direction: 'desc' }]);
    expect(announcer.announce.mock.calls).toEqual([['Sorted by Name, descending']]);

    sorting.sortBy(null);
    expect(sort()).toEqual([]);
    expect(announcer.announce).toHaveBeenLastCalledWith('Not sorted');
  });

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
      active.set({
        kind: 'cell',
        row: 1,
        column: 0,
        rowKey: 'a',
        columnId: 'name',
        place: { section: 'data', index: 0 },
        mode: 'navigation',
      });
      expect(sorting.onKey(enter())).toBe('pass');
      active.set({
        kind: 'cell',
        row: 0,
        column: 2,
        rowKey: null,
        columnId: 'note',
        place: { section: 'header' },
        mode: 'navigation',
      });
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

  describe('menu contributor', () => {
    const column = (id: string, sortable: boolean) =>
      ({ id, source: { id, header: id, sortable } }) as WjGridResolvedColumn<unknown>;

    it('offers items on a sortable column only', () => {
      const { sorting } = setUp();

      expect(sorting.offersItems(column('name', true).source)).toBe(true);
      expect(sorting.offersItems(column('note', false).source)).toBe(false);
    });

    it('puts the sort sentence first, as the caption of the radios', () => {
      const { sorting } = setUp([{ columnId: 'age', direction: 'desc' }]);

      const items = sorting.menuItems(column('age', true));

      expect(items.map((item) => [item.id, item.kind])).toEqual([
        ['sort-caption', 'caption'],
        ['sort-asc', 'radio'],
        ['sort-desc', 'radio'],
        ['sort-remove', 'command'],
      ]);
      expect(items[0].label).toBe('Sorted by Age, descending');
      expect(items[2].checked).toBe(true);
    });

    it.each([
      ['sort-asc', [{ columnId: 'name', direction: 'asc' }]],
      ['sort-desc', [{ columnId: 'name', direction: 'desc' }]],
      [
        'sort-add',
        [
          { columnId: 'age', direction: 'asc' },
          { columnId: 'name', direction: 'asc' },
        ],
      ],
      ['sort-remove', []],
    ] as const)('runs %s as a menu sort', (id, expected) => {
      const { sorting, sort } = setUp([{ columnId: 'age', direction: 'asc' }]);
      if (id === 'sort-remove') {
        sort.set([{ columnId: 'name', direction: 'asc' }]);
      } else if (id !== 'sort-add') {
        sort.set([]);
      }

      sorting.runMenuItem('name', id);

      expect(sort()).toEqual(expected);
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
