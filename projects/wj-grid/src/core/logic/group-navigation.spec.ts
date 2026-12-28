import { HeaderPlan, PlannedGroup, headerPlan } from './column-groups';
import {
  CellFocus,
  GridDims,
  GroupFocus,
  KeyMods,
  RESERVED,
  RowKeys,
  cellFocusAt,
} from './grid-navigation';
import {
  activeFragment,
  focusOnFragment,
  fragmentKeyOf,
  nextGroupCell,
  recoverGroupFocus,
} from './group-navigation';
import type { WjGridPin } from '../model/wj-grid-column-base';

/** "People" holds "Contact"; "Shift" is a second top group. */
const GROUPS = new Map<string, PlannedGroup>([
  ['people', { header: 'People', parent: undefined }],
  ['contact', { header: 'Contact', parent: 'people' }],
  ['shift', { header: 'Shift', parent: undefined }],
]);

const GROUP_OF: Record<string, string | undefined> = {
  name: undefined,
  phone: 'contact',
  email: 'contact',
  start: 'shift',
  end: 'shift',
  break: 'shift',
};

/**
 * The plan over `ids`, in that order. Row 1: a spacer over Name, People, Shift; row 2: a
 * spacer over Name, Contact, a spacer over the Shift columns.
 */
function planOf(ids: readonly string[], sides: Record<string, WjGridPin> = {}): HeaderPlan {
  return headerPlan({
    columns: ids.map((id) => ({ id, columnGroup: GROUP_OF[id], side: sides[id] ?? 'none' })),
    groups: GROUPS,
  });
}

const IDS = ['name', 'phone', 'email', 'start', 'end', 'break'];
const PLAN = planOf(IDS);
const DIMS: GridDims = {
  rowCount: 10,
  columnCount: IDS.length,
  pageTarget: (row, direction) => (direction === 1 ? row + 5 : Math.max(1, row - 5)),
  rtl: false,
};
const NONE: KeyMods = { ctrl: false, meta: false, shift: false, alt: false };
// Rows without keys: the cases here only read positions.
const KEYS: RowKeys = {
  top: [],
  data: Array.from({ length: DIMS.rowCount }, () => null),
  bottom: [],
};

function group(groupId: string, originColumnId: string): GroupFocus {
  return { kind: 'group', groupId, originColumnId, mode: 'navigation' };
}

function cell(row: number, column: number): CellFocus {
  return cellFocusAt(row, column, KEYS, IDS, 'navigation');
}

function press(
  active: GroupFocus | CellFocus,
  key: string,
  mods: Partial<KeyMods> = {},
  options: { plan?: HeaderPlan; ids?: readonly string[]; rtl?: boolean } = {},
) {
  return nextGroupCell(
    active,
    key,
    { ...NONE, ...mods },
    options.plan ?? PLAN,
    options.ids ?? IDS,
    { ...DIMS, rtl: options.rtl ?? false },
  );
}

describe('nextGroupCell', () => {
  describe('Up', () => {
    it('goes from a leaf header to its innermost group, with the column as origin', () => {
      expect(press(cell(0, 2), 'ArrowUp')).toEqual({ groupId: 'contact', originColumnId: 'email' });
    });

    it('skips the spacers under a shorter chain', () => {
      expect(press(cell(0, 3), 'ArrowUp')).toEqual({ groupId: 'shift', originColumnId: 'start' });
    });

    it('leaves a leaf header without a group, and data cells, to nextCell', () => {
      expect(press(cell(0, 0), 'ArrowUp')).toBeNull();
      expect(press(cell(3, 2), 'ArrowUp')).toBeNull();
    });

    it('goes from a group to its parent, keeping the origin column', () => {
      expect(press(group('contact', 'email'), 'ArrowUp')).toEqual({
        groupId: 'people',
        originColumnId: 'email',
      });
    });

    it('does nothing at depth 1', () => {
      expect(press(group('people', 'phone'), 'ArrowUp')).toBe(RESERVED);
    });
  });

  describe('Down', () => {
    it('goes to the child group over the origin column', () => {
      expect(press(group('people', 'email'), 'ArrowDown')).toEqual({
        groupId: 'contact',
        originColumnId: 'email',
      });
    });

    it("goes to the origin column's leaf header from the innermost group", () => {
      expect(press(group('contact', 'email'), 'ArrowDown')).toEqual({ row: 0, column: 2 });
    });

    it('goes past a spacer to the leaf header', () => {
      expect(press(group('shift', 'end'), 'ArrowDown')).toEqual({ row: 0, column: 4 });
    });
  });

  describe('Left and Right', () => {
    it('go to the next and previous group cell, the first column becoming the origin', () => {
      expect(press(group('people', 'email'), 'ArrowRight')).toEqual({
        groupId: 'shift',
        originColumnId: 'start',
      });
      expect(press(group('shift', 'break'), 'ArrowLeft')).toEqual({
        groupId: 'people',
        originColumnId: 'phone',
      });
    });

    it("skip spacers and stop at the row's edge", () => {
      expect(press(group('people', 'phone'), 'ArrowLeft')).toBe(RESERVED);
      expect(press(group('shift', 'start'), 'ArrowRight')).toBe(RESERVED);
      expect(press(group('contact', 'phone'), 'ArrowRight')).toBe(RESERVED);
    });

    it('are mirrored right to left', () => {
      expect(press(group('people', 'phone'), 'ArrowLeft', {}, { rtl: true })).toEqual({
        groupId: 'shift',
        originColumnId: 'start',
      });
      expect(press(group('people', 'phone'), 'ArrowRight', {}, { rtl: true })).toBe(RESERVED);
    });

    it('go from one fragment of a split group to the next cell', () => {
      const ids = ['break', 'name', 'phone', 'email', 'start', 'end'];
      const plan = planOf(ids);

      expect(press(group('shift', 'break'), 'ArrowRight', {}, { plan, ids })).toEqual({
        groupId: 'people',
        originColumnId: 'phone',
      });
      expect(press(group('people', 'phone'), 'ArrowRight', {}, { plan, ids })).toEqual({
        groupId: 'shift',
        originColumnId: 'start',
      });
    });
  });

  describe('Home and End', () => {
    it('go to the first and the last group cell of the row', () => {
      expect(press(group('shift', 'end'), 'Home')).toEqual({
        groupId: 'people',
        originColumnId: 'phone',
      });
      expect(press(group('people', 'email'), 'End')).toEqual({
        groupId: 'shift',
        originColumnId: 'start',
      });
    });
  });

  describe('Ctrl keys', () => {
    it('Ctrl+Home goes to the leaf header of the first column under a spacer', () => {
      expect(press(cell(4, 3), 'Home', { ctrl: true })).toEqual({ row: 0, column: 0 });
      expect(press(group('shift', 'end'), 'Home', { meta: true })).toEqual({ row: 0, column: 0 });
    });

    it('Ctrl+Home goes to the group of header row 1 over the first column', () => {
      const ids = ['phone', 'email', 'name'];

      expect(press(cell(4, 1), 'Home', { ctrl: true }, { plan: planOf(ids), ids })).toEqual({
        groupId: 'people',
        originColumnId: 'phone',
      });
    });

    it('Ctrl+End goes from a group to the last cell of the last data row', () => {
      expect(press(group('people', 'phone'), 'End', { ctrl: true })).toEqual({
        row: 10,
        column: 5,
      });
    });

    it('leaves other Ctrl keys', () => {
      expect(press(group('people', 'phone'), 'ArrowDown', { ctrl: true })).toBeNull();
      expect(press(cell(0, 2), 'ArrowUp', { ctrl: true })).toBeNull();
    });
  });

  describe('other keys on a group cell', () => {
    it('take PageUp, PageDown, Space and Shift+arrows without moving', () => {
      for (const key of ['PageUp', 'PageDown', ' ']) {
        expect(press(group('people', 'phone'), key)).toBe(RESERVED);
      }
      expect(press(group('people', 'phone'), 'ArrowDown', { shift: true })).toBe(RESERVED);
    });

    it('leave Alt keys, other Shift keys, Tab and Enter', () => {
      expect(press(group('people', 'phone'), 'ArrowDown', { alt: true })).toBeNull();
      expect(press(group('people', 'phone'), 'Home', { shift: true })).toBeNull();
      expect(press(group('people', 'phone'), 'Tab')).toBeNull();
      expect(press(group('people', 'phone'), 'Enter')).toBeNull();
    });
  });

  it('leaves every key to nextCell in a grid without groups', () => {
    const plan = planOf(['name']);

    expect(press(cell(0, 0), 'Home', { ctrl: true }, { plan, ids: ['name'] })).toBeNull();
  });
});

describe('activeFragment and fragmentKeyOf', () => {
  it('find the fragment that spans the origin column', () => {
    const ids = ['break', 'name', 'start', 'end'];
    const plan = planOf(ids);

    expect(activeFragment(group('shift', 'end'), plan, ids)?.cell.key).toBe('shift#1');
    expect(fragmentKeyOf(group('shift', 'break'), plan, ids)).toBe('shift#0');
    expect(activeFragment(group('shift', 'name'), plan, ids)).toBeNull();
  });
});

describe('recoverGroupFocus', () => {
  it('keeps the same focus while a fragment spans the origin column', () => {
    const active = group('shift', 'end');

    expect(
      recoverGroupFocus(active, planOf(['end', 'name', 'start']), ['end', 'name', 'start']),
    ).toBe(active);
  });

  it("goes to the group's first fragment when the origin column left the group", () => {
    const ids = ['name', 'start', 'end'];

    expect(recoverGroupFocus(group('shift', 'break'), planOf(ids), ids)).toEqual(
      group('shift', 'start'),
    );
  });

  it('gives up when the group has no shown column', () => {
    const ids = ['name', 'phone'];

    expect(recoverGroupFocus(group('shift', 'start'), planOf(ids), ids)).toBeNull();
  });

  it('gives up in card layout, which draws no group cell (#328, D8)', () => {
    const ids = ['name', 'start', 'end'];
    const active = group('shift', 'end');

    expect(recoverGroupFocus(active, planOf(ids), ids, 'cards')).toBeNull();
    expect(recoverGroupFocus(active, planOf(ids), ids, 'table')).toBe(active);
  });
});

describe('focusOnFragment', () => {
  const ids = ['start', 'name', 'end', 'break'];
  const plan = planOf(ids, { start: 'start' });

  it('keeps the current origin column when the fragment spans it', () => {
    expect(focusOnFragment('shift#1', group('shift', 'break'), plan, ids)).toEqual(
      group('shift', 'break'),
    );
    expect(focusOnFragment('shift#1', { ...cell(0, 0), columnId: 'end' }, plan, ids)).toEqual(
      group('shift', 'end'),
    );
  });

  it("takes the fragment's first column otherwise", () => {
    expect(focusOnFragment('shift#1', group('shift', 'start'), plan, ids)).toEqual(
      group('shift', 'end'),
    );
    expect(focusOnFragment('shift#0', null, plan, ids)).toEqual(group('shift', 'start'));
  });

  it('ignores an unknown key', () => {
    expect(focusOnFragment('shift#9', null, plan, ids)).toBeNull();
  });
});
