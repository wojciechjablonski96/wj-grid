import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridSortDirection } from '../../core/model/wj-grid-sort';
import { sortMenuItems } from './sort-menu-items';

/* The sort items of a header's menu. */

interface Row {
  a: string;
}

const T = WJ_GRID_EN.texts;
const SENTENCE = 'Sorted by A, ascending';

const SORTS: WjGridColumn<Row> = { id: 'sorts', header: 'Sorts', field: 'a', sortable: true };
const PLAIN: WjGridColumn<Row> = { id: 'plain', header: 'Plain', field: 'a', resizable: true };

function itemsOf(
  column: WjGridColumn<Row>,
  sort: Record<string, WjGridSortDirection> = {},
  most = Infinity,
) {
  const keys = new Map(Object.entries(sort).map(([id, direction]) => [id, { direction }]));
  return sortMenuItems(column, keys, most, SENTENCE, T);
}

describe('sortMenuItems', () => {
  it('agrees with offersItems: items exactly for a sortable column', () => {
    expect(itemsOf(SORTS).length).toBeGreaterThan(0);
    expect(itemsOf(PLAIN, { sorts: 'asc' })).toEqual([]);
  });

  it('offers to add a column only while the sort has room', () => {
    const ids = (most: number) => itemsOf(SORTS, { other: 'asc' }, most).map(({ id }) => id);
    expect(ids(2)).toContain('sort-add');
    expect(ids(1)).not.toContain('sort-add');
  });

  it('starts with the whole sort in words, as a caption', () => {
    expect(itemsOf(SORTS)[0]).toEqual({
      id: 'sort-caption',
      label: SENTENCE,
      kind: 'caption',
      group: 'sort',
    });
  });

  it('lists the two radios alone, unchecked, when nothing is sorted', () => {
    expect(itemsOf(SORTS).slice(1)).toEqual([
      {
        id: 'sort-asc',
        label: T.menuSortAscending,
        kind: 'radio',
        checked: false,
        group: 'sort',
        icon: 'arrow-up',
      },
      {
        id: 'sort-desc',
        label: T.menuSortDescending,
        kind: 'radio',
        checked: false,
        group: 'sort',
        icon: 'arrow-down',
      },
    ]);
  });

  it('checks the direction of a key and offers Remove from sort', () => {
    const items = itemsOf(SORTS, { a: 'asc', sorts: 'desc' });

    expect(items.map((item) => [item.id, item.checked])).toEqual([
      ['sort-caption', undefined],
      ['sort-asc', false],
      ['sort-desc', true],
      ['sort-remove', undefined],
    ]);
    expect(items[3]).toEqual({
      id: 'sort-remove',
      label: T.menuRemoveFromSort,
      kind: 'command',
      group: 'sort',
      icon: 'unsorted',
    });
  });

  it('offers Add to sort on a column that is not a key while another is', () => {
    const items = itemsOf(SORTS, { a: 'asc' });

    expect(items.map((item) => item.id)).toEqual([
      'sort-caption',
      'sort-asc',
      'sort-desc',
      'sort-add',
    ]);
    expect(items[3].label).toBe(T.menuAddToSort);
  });

  it('never disables a sort item', () => {
    expect(itemsOf(SORTS, { a: 'asc' }).some((item) => item.disabled)).toBe(false);
  });
});
