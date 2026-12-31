import { signal } from '@angular/core';
import type { DataItem } from '../../core/logic/group-rows';
import { TreeGap } from '../../core/logic/tree-gap';
import type { TreeRow } from '../../core/logic/row-tree';
import { GapRows } from './gap-rows';

/* The rows that stand for what a server has more of (#785, D5; #885, D11). */

interface Folder {
  readonly id: number;
}

const PARENT = { key: 7, row: { id: 7 } } as unknown as TreeRow<Folder>;
const GAP = new TreeGap({ path: '[7]' }, PARENT);

/** A page with the folder, a file and the gap; the active cell is in the third column. */
function setUp({ row = 2, keys = [7, 8, GAP.key] as readonly unknown[], isRtl = false } = {}) {
  const more = vi.fn();
  const activate = vi.fn();
  const items: readonly DataItem<Folder>[] = [{ id: 7 }, { id: 8 }, GAP];
  const active = {
    kind: 'cell',
    place: { section: 'data', index: row },
    row,
    column: 2,
  } as const;
  const gaps = new GapRows<Folder>({
    loads: { more },
    items: signal(items),
    keys: signal(keys),
    counts: signal({ top: 0, data: 3, bottom: 0 }),
    focus: { active: signal(active), activate },
    isRtl: () => isRtl,
  } as unknown as ConstructorParameters<typeof GapRows<Folder>>[0]);
  return { gaps, more, activate };
}

const key = (name: string, init: KeyboardEventInit = {}): KeyboardEvent =>
  new KeyboardEvent('keydown', { key: name, cancelable: true, ...init });

/** The header is row 0. */
function cellOf(row: number): HTMLElement {
  const cell = document.createElement('div');
  cell.dataset['row'] = String(row);
  return cell;
}

describe('GapRows: keys', () => {
  it('asks for more with Enter, once while it is held', () => {
    const { gaps, more } = setUp();
    const enter = key('Enter');
    expect(gaps.onKey(enter)).toBe('stop');
    expect(enter.defaultPrevented).toBe(true);
    expect(gaps.onKey(key('Enter', { repeat: true }))).toBe('stop');
    expect(more.mock.calls).toEqual([[7]]);
  });

  it.each([
    { name: 'ArrowLeft', isRtl: false },
    { name: 'ArrowRight', isRtl: true },
  ])('goes to the row it is under with $name when RTL is $isRtl', ({ name, isRtl }) => {
    const { gaps, activate } = setUp({ isRtl });
    expect(gaps.onKey(key(name))).toBe('stop');
    expect(activate.mock.calls[0][0]).toEqual({ row: 1, column: 2 });
  });

  it('goes nowhere when that row is on another page', () => {
    const { gaps, activate } = setUp({ keys: [8, GAP.key] });
    expect(gaps.onKey(key('ArrowLeft'))).toBe('stop');
    expect(activate).not.toHaveBeenCalled();
  });

  it('leaves other keys, and other rows, to who comes next', () => {
    const { gaps, more } = setUp();
    expect(gaps.onKey(key('Enter', { ctrlKey: true }))).toBe('pass');
    expect(gaps.onKey(key('ArrowRight'))).toBe('pass');
    expect(gaps.onKey(key('ArrowDown'))).toBe('pass');
    expect(setUp({ row: 1 }).gaps.onKey(key('Enter'))).toBe('pass');
    expect(more).not.toHaveBeenCalled();
  });
});

describe('GapRows: clicks', () => {
  const click = new MouseEvent('click', { button: 0 });

  it('asks for more, so the row is not selected', () => {
    const { gaps, more } = setUp();
    const cell = cellOf(3);
    expect(gaps.onClick(click, cell, cell)).toBe(true);
    expect(more.mock.calls).toEqual([[7]]);
  });

  it('does nothing on other rows, at the end of a drag, or with another button', () => {
    const { gaps, more } = setUp();
    const cell = cellOf(3);
    const other = cellOf(2);
    expect(gaps.onClick(click, other, other)).toBe(false);
    expect(gaps.onClick(click, cell, other)).toBe(false);
    expect(gaps.onClick(click, null, null)).toBe(false);
    expect(gaps.onClick(new MouseEvent('click', { button: 2 }), cell, cell)).toBe(false);
    expect(more).not.toHaveBeenCalled();
  });
});
