import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { WjGridResolvedColumn } from '../../core/logic/resolve-column';
import { WjGridIntl } from '../../core/i18n/wj-grid-intl';
import type { WjGridPin } from '../../core/model/wj-grid-column';
import { ColumnPinning } from './column-pinning';

/** The grid context, named through the constructor: a feature spec does not import grid/. */
type Context = ConstructorParameters<typeof ColumnPinning<unknown>>[0];

const HEADERS: Record<string, string> = { name: 'Name', age: 'Age' };

/**
 * Two shown columns of 4rem; the grid 20rem wide, so one side holds up to 10rem. The
 * stub's pin writes the chosen side, and a chosen side sticks unless `paused` says otherwise.
 */
function setUp({ pinColumns = true, rtl = false, width = 20 } = {}) {
  const sides = signal<ReadonlyMap<string, WjGridPin>>(new Map());
  const paused = signal<ReadonlySet<string>>(new Set());
  const resolved = ['name', 'age'].map((id) => ({ id }) as WjGridResolvedColumn<unknown>);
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
    headerOf: (id: string) => HEADERS[id] ?? id,
  };
  const focus = { activate: vi.fn() };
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
  return { pinning, columnModel, sides, paused, focus, announced, column: resolved[1] };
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
