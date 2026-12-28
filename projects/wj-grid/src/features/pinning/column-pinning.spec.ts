import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MenuFragment, MenuItem } from '../../core/contracts/menu-contributor';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type { WjGridPin } from '../../core/model/wj-grid-column-base';
import { ColumnPinning } from './column-pinning';

/** The grid context, named through the constructor: a feature spec does not import grid/. */
type Context = ConstructorParameters<typeof ColumnPinning<unknown>>[0];

const HEADERS: Record<string, string> = { name: 'Name', age: 'Age', city: 'City' };

/**
 * Three shown columns of 4rem, Age and City in the group "Info"; the grid 20rem wide, so one side
 * holds up to 10rem. The stub's pin writes the chosen side, and a chosen side sticks unless
 * `paused` says otherwise.
 */
function setUp({ pinColumns = true, rtl = false, width = 20 } = {}) {
  const sides = signal<ReadonlyMap<string, WjGridPin>>(new Map());
  const paused = signal<ReadonlySet<string>>(new Set());
  const resolved = ['name', 'age', 'city'].map((id) => ({ id }) as WjGridResolvedColumn<unknown>);
  const columnModel = {
    chosenSides: sides,
    resolved: () => resolved,
    pinnedWidth: () => 4,
    widthRem: () => width,
    pinLayout: () => ({
      side: new Set([...sides().keys()].filter((id) => !paused().has(id))),
    }),
    pin: vi.fn((id: string, pin: WjGridPin) =>
      sides.update((sides) => new Map(sides).set(id, pin)),
    ),
    pinMany: vi.fn((ids: readonly string[], pin: WjGridPin) =>
      sides.update((sides) => new Map([...sides, ...ids.map((id) => [id, pin] as const)])),
    ),
    headerOf: (id: string) => HEADERS[id] ?? id,
    moveGroups: () => ({
      chains: new Map([
        ['name', []],
        ['age', ['info']],
        ['city', ['info']],
      ]),
    }),
  };
  const focus = { activate: vi.fn(), activateGroup: vi.fn() };
  const announcer = { announceLater: vi.fn() };
  const grid = {
    pinColumns: () => pinColumns,
    isRtl: () => rtl,
    intl: TestBed.inject(WjGridIntl),
    columnModel,
    focus,
    announcer,
  } as unknown as Context;
  const pinning = new ColumnPinning(grid);
  const announced = () =>
    announcer.announceLater.mock.calls.map(([text]) => (text as () => string)());
  const info: MenuFragment<unknown> = {
    target: { kind: 'group', key: 'info:age', groupId: 'info', originColumnId: 'age' },
    header: 'Info',
    columns: resolved.slice(1),
  };
  return { pinning, columnModel, sides, paused, focus, announced, column: resolved[1], info };
}

/** Each item as `[id, checked, disabled]`. */
function states(items: readonly MenuItem[]): [string, boolean, boolean][] {
  return items.map((item) => [item.id, !!item.checked, !!item.disabled]);
}

describe('ColumnPinning', () => {
  it('never gives a column a menu on its own', () => {
    expect(setUp().pinning.offersItems()).toBe(false);
  });

  it('offers no pin item without pinColumns', () => {
    const { pinning, column } = setUp({ pinColumns: false });

    expect(pinning.menuItems(column)).toEqual([]);
  });

  it('builds the pin items from the chosen side and the room on each side', () => {
    const { pinning, sides, column } = setUp();
    sides.set(new Map([['age', 'end']]));

    expect(
      pinning.menuItems(column).map((item) => [item.id, !!item.checked, !!item.disabled]),
    ).toEqual([
      ['pin-left', false, false],
      ['pin-right', true, false],
      ['unpin', false, false],
    ]);
  });

  it('says a pinned column is paused, and disables a side without room', () => {
    const narrow = setUp({ width: 6 });
    narrow.sides.set(new Map([['age', 'end']]));
    narrow.paused.set(new Set(['age']));
    const items = narrow.pinning.menuItems(narrow.column);

    expect(items.find((item) => item.id === 'pin-right')!.hint).toBe(
      TestBed.inject(WjGridIntl).texts().pinPaused,
    );
    expect(items.find((item) => item.id === 'pin-left')!.disabled).toBe(true);
  });

  it('pins, keeps focus on the header, revealed, and announces the side', () => {
    const { pinning, columnModel, focus, announced } = setUp();

    pinning.runMenuItem('age', 'pin-left');

    expect(columnModel.pin).toHaveBeenCalledWith('age', 'start');
    expect(focus.activate).toHaveBeenCalledWith({ row: 0, column: 1 }, { reveal: 'nearest' });
    expect(announced()).toEqual(['Age pinned left']);
  });

  it('maps the physical sides in right-to-left, and Unpin to none', () => {
    const { pinning, columnModel, announced } = setUp({ rtl: true });

    pinning.runMenuItem('age', 'pin-left');
    pinning.runMenuItem('age', 'unpin');

    expect(columnModel.pin.mock.calls).toEqual([
      ['age', 'end'],
      ['age', 'none'],
    ]);
    expect(announced()).toEqual(['Age pinned left', 'Age unpinned']);
  });

  it('the checked side changes nothing and announces nothing', () => {
    const { pinning, columnModel, sides, announced } = setUp();
    sides.set(new Map([['age', 'end']]));

    pinning.runMenuItem('age', 'pin-right');

    expect(columnModel.pin).not.toHaveBeenCalled();
    expect(announced()).toEqual([]);
  });
});

describe('ColumnPinning on a group cell (#449)', () => {
  it('gives every group cell a menu with pinColumns, and no item without it', () => {
    expect(setUp().pinning.offersGroupItems()).toBe(true);
    const off = setUp({ pinColumns: false });
    expect(off.pinning.offersGroupItems()).toBe(false);
    expect(off.pinning.groupMenuItems(off.info)).toEqual([]);
  });

  it('checks the side every column of the group shares (D6)', () => {
    const { pinning, sides, info } = setUp();
    sides.set(
      new Map([
        ['age', 'end'],
        ['city', 'end'],
      ]),
    );

    expect(states(pinning.groupMenuItems(info))).toEqual([
      ['pin-left', false, false],
      ['pin-right', true, false],
      ['unpin', false, false],
    ]);
  });

  it('checks no side when the columns differ, and offers Unpin (D6)', () => {
    const { pinning, sides, info } = setUp();
    sides.set(new Map([['age', 'start']]));

    expect(states(pinning.groupMenuItems(info))).toEqual([
      ['pin-left', false, false],
      ['pin-right', false, false],
      ['unpin', false, false],
    ]);
  });

  it('disables a side the whole group would pause', () => {
    const { pinning, sides, info } = setUp();
    sides.set(new Map([['name', 'start']]));

    expect(states(pinning.groupMenuItems(info))).toEqual([
      ['pin-left', false, true],
      ['pin-right', false, true],
    ]);
  });

  it('pins every shown column of the group in one write, activates the group cell and announces', () => {
    const { pinning, columnModel, focus, announced, info } = setUp();

    pinning.runGroupMenuItem(info, 'pin-left');

    expect(columnModel.pinMany).toHaveBeenCalledExactlyOnceWith(['age', 'city'], 'start');
    expect(focus.activateGroup).toHaveBeenCalledWith('info', 'age', { reveal: 'nearest' });
    expect(announced()).toEqual(['Info pinned left']);
  });

  it('pins a group split over two sides whole, and Unpin unpins it whole', () => {
    const { pinning, columnModel, sides, announced, info } = setUp({ rtl: true });
    sides.set(new Map([['age', 'end']]));

    pinning.runGroupMenuItem(info, 'pin-left');
    pinning.runGroupMenuItem(info, 'unpin');

    expect(columnModel.pinMany.mock.calls).toEqual([
      [['age', 'city'], 'end'],
      [['age', 'city'], 'none'],
    ]);
    expect(announced()).toEqual(['Info pinned left', 'Info unpinned']);
  });

  it('the side the whole group has changes nothing', () => {
    const { pinning, columnModel, announced, info } = setUp();

    pinning.runGroupMenuItem(info, 'unpin');

    expect(columnModel.pinMany).not.toHaveBeenCalled();
    expect(announced()).toEqual([]);
  });
});
