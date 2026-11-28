import { WjGridColumn } from '../../core/model/wj-grid-column';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { WjGridSortDirection } from '../../core/model/wj-grid-sort';
import { MenuItem, MenuPinState, menuItems } from './menu-item';

/*
 * The items of a header's menu (docs/designs/wj-grid-265-header-menu.md § 2, D7; the column group:
 * docs/designs/wj-grid-262-column-reorder.md D10; the pin group:
 * docs/designs/wj-grid-263-column-pinning.md § 9, D7, D8).
 */

interface Row {
  a: string;
  b: string;
}

const T = WJ_GRID_EN.texts;

const COLUMNS: WjGridColumn<Row>[] = [
  { id: 'a', header: 'A', field: 'a', resizable: true },
  { id: 'b', header: 'B', field: 'b', resizable: true },
  { id: 'plain', header: 'Plain', field: 'a' },
  { id: 'sorts', header: 'Sorts', field: 'a', sortable: true },
  { id: 'both', header: 'Both', field: 'b', sortable: true, resizable: true },
];

function itemsOf(
  id: string,
  widths: Record<string, number> = {},
  sort: Record<string, WjGridSortDirection> = {},
  column: {
    chooser?: boolean;
    hideable?: boolean;
    reorder?: boolean;
    shownCount?: number;
    pin?: MenuPinState | null;
  } = {},
): MenuItem[] {
  const declared = COLUMNS.find((c) => c.id === id)!;
  const keys = new Map(Object.entries(sort).map(([key, direction]) => [key, { direction }]));
  return menuItems(
    declared,
    {
      columns: COLUMNS,
      widths,
      sort: keys,
      chooser: column.chooser ?? false,
      hideable: column.hideable ?? false,
      reorder: column.reorder ?? false,
      shownCount: column.shownCount ?? COLUMNS.length,
      pin: column.pin ?? null,
    },
    T,
  );
}

function ids(items: MenuItem[]): string[] {
  return items.map((i) => i.id);
}

function checked(items: MenuItem[]): Record<string, boolean> {
  return Object.fromEntries(
    items.filter((i) => i.kind === 'radio').map((i) => [i.id, !!i.checked]),
  );
}

function disabled(items: MenuItem[]): Record<string, boolean> {
  return Object.fromEntries(items.map((i) => [i.id, !!i.disabled]));
}

describe('menuItems', () => {
  it('lists the width commands of a resizable column, in order, in one group', () => {
    const items = itemsOf('a');

    expect(items.map((i) => [i.id, i.label, i.kind, i.group])).toEqual([
      ['resize', T.menuResize, 'command', 'width'],
      ['fit', T.menuFit, 'command', 'width'],
      ['reset-width', T.menuResetWidth, 'command', 'width'],
      ['reset-all-widths', T.menuResetAllWidths, 'command', 'width'],
    ]);
  });

  it('gives a column that neither sorts nor resizes no menu', () => {
    expect(itemsOf('plain')).toEqual([]);
  });

  it('lists the sort radios of a sortable column, alone when nothing is sorted', () => {
    expect(itemsOf('sorts').map((i) => [i.id, i.label, i.kind, i.group])).toEqual([
      ['sort-asc', T.menuSortAscending, 'radio', 'sort'],
      ['sort-desc', T.menuSortDescending, 'radio', 'sort'],
    ]);
    expect(checked(itemsOf('sorts'))).toEqual({ 'sort-asc': false, 'sort-desc': false });
  });

  it('checks the direction of a key and offers Remove from sort', () => {
    const items = itemsOf('sorts', {}, { a: 'asc', sorts: 'desc' });

    expect(ids(items)).toEqual(['sort-asc', 'sort-desc', 'sort-remove']);
    expect(checked(items)).toEqual({ 'sort-asc': false, 'sort-desc': true });
    expect(items[2]).toEqual({
      id: 'sort-remove',
      label: T.menuRemoveFromSort,
      kind: 'command',
      group: 'sort',
    });
  });

  it('offers Add to sort on a column that is not a key while another is', () => {
    const items = itemsOf('sorts', {}, { a: 'asc' });

    expect(ids(items)).toEqual(['sort-asc', 'sort-desc', 'sort-add']);
    expect(checked(items)).toEqual({ 'sort-asc': false, 'sort-desc': false });
    expect(items[2].label).toBe(T.menuAddToSort);
  });

  it('puts the sort group before the width group', () => {
    expect(itemsOf('both', {}, { both: 'asc' }).map((i) => [i.id, i.group])).toEqual([
      ['sort-asc', 'sort'],
      ['sort-desc', 'sort'],
      ['sort-remove', 'sort'],
      ['resize', 'width'],
      ['fit', 'width'],
      ['reset-width', 'width'],
      ['reset-all-widths', 'width'],
    ]);
  });

  it('#262 D10: offers Hide column only when the column can be hidden', () => {
    expect(ids(itemsOf('plain', {}, {}, { hideable: true }))).toEqual(['hide']);
    expect(itemsOf('plain', {}, {}, { hideable: true })[0]).toEqual({
      id: 'hide',
      label: T.menuHide,
      kind: 'command',
      group: 'column',
    });
    expect(ids(itemsOf('sorts'))).not.toContain('hide');
  });

  it('#262 D10: offers Columns… only when the chooser is available', () => {
    expect(itemsOf('plain', {}, {}, { chooser: true })).toEqual([
      { id: 'columns', label: T.menuColumns, kind: 'command', group: 'column' },
    ]);
    expect(ids(itemsOf('a'))).not.toContain('columns');
  });

  it('#262 D8, D10: offers Move column only with reorderColumns, disabled for one shown column', () => {
    expect(itemsOf('plain', {}, {}, { reorder: true })).toEqual([
      { id: 'move', label: T.menuMove, kind: 'command', group: 'column', disabled: false },
    ]);
    expect(disabled(itemsOf('plain', {}, {}, { reorder: true, shownCount: 1 }))).toEqual({
      move: true,
    });
    expect(ids(itemsOf('both'))).not.toContain('move');
  });

  it('#262 D10: puts the column group after sort and width: Move, Hide, Columns…', () => {
    const items = itemsOf('both', {}, {}, { chooser: true, hideable: true, reorder: true });

    expect(items.map((i) => [i.id, i.group])).toEqual([
      ['sort-asc', 'sort'],
      ['sort-desc', 'sort'],
      ['resize', 'width'],
      ['fit', 'width'],
      ['reset-width', 'width'],
      ['reset-all-widths', 'width'],
      ['move', 'column'],
      ['hide', 'column'],
      ['columns', 'column'],
    ]);
  });

  it('never disables a sort item', () => {
    expect(itemsOf('sorts', {}, { a: 'asc' }).some((i) => i.disabled)).toBe(false);
  });

  it('disables both resets without any entry; Resize and Fit never', () => {
    expect(disabled(itemsOf('a'))).toEqual({
      resize: false,
      fit: false,
      'reset-width': true,
      'reset-all-widths': true,
    });
  });

  it("enables Reset width with the column's own entry", () => {
    expect(disabled(itemsOf('a', { a: 12 }))['reset-width']).toBe(false);
    expect(disabled(itemsOf('b', { a: 12 }))['reset-width']).toBe(true);
  });

  it('enables Reset all with an entry of any declared resizable column', () => {
    expect(disabled(itemsOf('b', { a: 12 }))['reset-all-widths']).toBe(false);
  });

  it('keeps Reset all disabled with entries only for unknown or non-resizable columns', () => {
    const items = itemsOf('a', { gone: 12, plain: 9 });

    expect(disabled(items)['reset-all-widths']).toBe(true);
  });

  describe('#263 pin group', () => {
    const FREE = { start: true, end: true };

    function pinOf(state: Partial<MenuPinState> = {}): MenuItem[] {
      return itemsOf(
        'plain',
        {},
        {},
        {
          pin: { side: 'none', paused: false, canPin: FREE, rtl: false, ...state },
        },
      ).filter((i) => i.group === 'pin');
    }

    it('#263 D2: offers no pin item without pinColumns', () => {
      expect(itemsOf('both', {}, {}, { pin: null }).some((i) => i.group === 'pin')).toBe(false);
    });

    it('#263 D7: offers Pin left and Pin right, unchecked, on an unpinned column', () => {
      expect(pinOf()).toEqual([
        { id: 'pin-left', label: T.menuPinLeft, kind: 'radio', checked: false, group: 'pin' },
        { id: 'pin-right', label: T.menuPinRight, kind: 'radio', checked: false, group: 'pin' },
      ]);
    });

    it.each([
      { side: 'start', rtl: false, left: true },
      { side: 'end', rtl: false, left: false },
      { side: 'start', rtl: true, left: false },
      { side: 'end', rtl: true, left: true },
    ] as const)(
      '#263 D7: checks the physical side of $side (rtl: $rtl) and offers Unpin',
      ({ side, rtl, left }) => {
        const items = pinOf({ side, rtl });

        expect(ids(items)).toEqual(['pin-left', 'pin-right', 'unpin']);
        expect(checked(items)).toEqual({ 'pin-left': left, 'pin-right': !left });
        expect(items[2]).toEqual({
          id: 'unpin',
          label: T.menuUnpin,
          kind: 'command',
          group: 'pin',
        });
      },
    );

    it.each([
      { canPin: { start: false, end: true }, rtl: false, off: 'pin-left' },
      { canPin: { start: true, end: false }, rtl: false, off: 'pin-right' },
      { canPin: { start: false, end: true }, rtl: true, off: 'pin-right' },
      { canPin: { start: true, end: false }, rtl: true, off: 'pin-left' },
    ] as const)(
      '#263 D8: disables a radio that would pause its side, with a hint ($off, rtl: $rtl)',
      ({ canPin, rtl, off }) => {
        const items = pinOf({ canPin, rtl });
        const item = items.find((i) => i.id === off)!;
        const other = items.find((i) => i.id !== off)!;

        expect(item.disabled).toBe(true);
        expect(item.hint).toBe(T.pinNoSpace);
        expect(other.disabled).toBeFalsy();
        expect(other.hint).toBeUndefined();
      },
    );

    it('#263 D8: keeps the checked radio of a paused side enabled, with its hint, and Unpin', () => {
      const items = pinOf({ side: 'end', paused: true, canPin: { start: true, end: false } });

      expect(items.map((i) => [i.id, !!i.checked, !!i.disabled, i.hint])).toEqual([
        ['pin-left', false, false, undefined],
        ['pin-right', true, false, T.pinPaused],
        ['unpin', false, false, undefined],
      ]);
    });

    it('#263 D8: disables both radios when neither side has room', () => {
      const items = pinOf({ canPin: { start: false, end: false } });

      expect(disabled(items)).toEqual({ 'pin-left': true, 'pin-right': true });
    });

    it('#263 D7: puts the pin group between width and column', () => {
      const items = itemsOf(
        'both',
        {},
        {},
        {
          reorder: true,
          pin: { side: 'start', paused: false, canPin: FREE, rtl: false },
        },
      );

      expect(items.map((i) => i.group)).toEqual([
        'sort',
        'sort',
        'width',
        'width',
        'width',
        'width',
        'pin',
        'pin',
        'pin',
        'column',
      ]);
    });
  });
});
