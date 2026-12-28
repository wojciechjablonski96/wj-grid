import {
  NO_PIN_LAYOUT,
  PinnedColumn,
  chosenSides,
  fragmentPin,
  pinSideOf,
  pinSideOrder,
  pinLayout,
  samePinLayout,
  wouldPause,
} from './pin-layout';
import type { WjGridPin } from '../model/wj-grid-column-base';

/** Ids as one string per letter, so the tables stay readable: 'ABC' is ['A', 'B', 'C']. */
function ids(letters: string): string[] {
  return letters.split('');
}

/** Sides from a string per letter: 's' start, 'e' end, '-' none; 'AB', 's-' is A start, B none. */
function sidesOf(letters: string, pins: string): Map<string, WjGridPin> {
  const byLetter: Record<string, WjGridPin> = { s: 'start', e: 'end', '-': 'none' };
  return new Map(ids(letters).map((id, index) => [id, byLetter[pins[index]]]));
}

/** Columns of the given widths, named A, B, C… */
function columnsOf(...widths: number[]): PinnedColumn[] {
  return widths.map((width, index) => ({ id: String.fromCodePoint(65 + index), width }));
}

describe('chosenSides', () => {
  const columns = [
    { id: 'A', pinned: 'start' as const },
    { id: 'B' },
    { id: 'C', pinned: 'end' as const },
  ];

  it('gives the declared sides without entries', () => {
    expect([...chosenSides(columns, {}, true)]).toEqual([
      ['A', 'start'],
      ['B', 'none'],
      ['C', 'end'],
    ]);
  });

  it("lets the user's entries win, 'none' included", () => {
    const sides = chosenSides(columns, { A: 'none', B: 'end', C: 'start' }, true);
    expect([...sides.values()]).toEqual(['none', 'end', 'start']);
  });

  it('ignores the entries when the user cannot pin', () => {
    const sides = chosenSides(columns, { A: 'none', B: 'end' }, false);
    expect([...sides.values()]).toEqual(['start', 'none', 'end']);
  });

  it('ignores values that are not a side and keeps unknown entries out of the map', () => {
    const sides = chosenSides(columns, { A: 'left', B: 1, Z: 'start' }, true);
    expect([...sides]).toEqual([
      ['A', 'start'],
      ['B', 'none'],
      ['C', 'end'],
    ]);
  });
});

describe('pinSideOrder', () => {
  const cases: [string, string, string, string, string][] = [
    ['no pins keeps the order', 'ABCD', 'ABCD', '----', 'ABCD'],
    ['start ones go first, in their order', 'ABCD', 'ABCD', '-s-s', 'BDAC'],
    ['end ones go last, in their order', 'ABCD', 'ABCD', 'e-e-', 'BDAC'],
    ['both sides', 'ABCD', 'ABCD', 'e-s-', 'CBDA'],
    ['unknown ids stay with the unpinned', 'AZB', 'AB', 'se', 'AZB'],
  ];
  it.each(cases)('%s', (_, order, declared, pins, expected) => {
    expect(pinSideOrder(ids(order), sidesOf(declared, pins)).join('')).toBe(expected);
  });

  it('returns the same array when nothing moves', () => {
    const order = ids('ABC');
    expect(pinSideOrder(order, sidesOf('ABC', 's-e'))).toBe(order);
    expect(pinSideOrder(order, sidesOf('ABC', '---'))).toBe(order);
  });
});

describe('pinLayout', () => {
  it('sticks nothing without pins', () => {
    expect(pinLayout(columnsOf(5, 5), sidesOf('AB', '--'), 100)).toBe(NO_PIN_LAYOUT);
  });

  it('gives each stuck column the widths before it, on its own side', () => {
    const layout = pinLayout(columnsOf(4, 6, 10, 3, 5), sidesOf('ABCDE', 'ss-ee'), 100);
    expect([...layout.side]).toEqual([
      ['A', 'start'],
      ['B', 'start'],
      ['E', 'end'],
      ['D', 'end'],
    ]);
    expect(layout.offset.get('A')).toBe(0);
    expect(layout.offset.get('B')).toBe(4);
    expect(layout.offset.get('E')).toBe(0);
    expect(layout.offset.get('D')).toBe(5);
    expect([...layout.edges]).toEqual(['B', 'D']);
    expect([layout.start, layout.end]).toEqual([10, 8]);
  });

  // Widths: start 10, end 8; the threshold is half the grid.
  const cases: [string, number, number, number][] = [
    ['both fit at exactly half', 36, 10, 8],
    ['both over half: the end side pauses', 35, 10, 0],
    ['the start side alone over half: both pause', 19, 0, 0],
    ['an unmeasured grid pauses nothing', Infinity, 10, 8],
  ];
  it.each(cases)('%s', (_, width, start, end) => {
    const layout = pinLayout(columnsOf(4, 6, 10, 3, 5), sidesOf('ABCDE', 'ss-ee'), width);
    expect([layout.start, layout.end]).toEqual([start, end]);
    expect(layout.side.has('A')).toBe(start > 0);
    expect(layout.side.has('E')).toBe(end > 0);
  });

  it('counts only shown columns', () => {
    // C is pinned but hidden: it is not among the columns.
    const layout = pinLayout(columnsOf(4, 6), sidesOf('ABC', 's-s'), 20);
    expect(layout.start).toBe(4);
  });

  it('compares by value', () => {
    const a = pinLayout(columnsOf(4, 6), sidesOf('AB', 's-'), 100);
    const b = pinLayout(columnsOf(4, 8), sidesOf('AB', 's-'), 100);
    const c = pinLayout(columnsOf(5, 6), sidesOf('AB', 's-'), 100);
    expect(samePinLayout(a, b)).toBe(true);
    expect(samePinLayout(a, c)).toBe(false);
    expect(samePinLayout(a, NO_PIN_LAYOUT)).toBe(false);
  });
});

describe('wouldPause', () => {
  const columns = columnsOf(8, 8, 8);

  it('is false while the side still fits', () => {
    expect(wouldPause(columns, sidesOf('ABC', 's--'), 40, ['B'], 'start')).toBe(false);
  });

  it('is true when the end side would go over the threshold', () => {
    expect(wouldPause(columns, sidesOf('ABC', 'se-'), 40, ['C'], 'end')).toBe(true);
  });

  it('is true when the start side alone would', () => {
    expect(wouldPause(columns, sidesOf('ABC', 'ss-'), 40, ['C'], 'start')).toBe(true);
  });

  it('is false on an unmeasured grid', () => {
    expect(wouldPause(columns, sidesOf('ABC', 'ss-'), Infinity, ['C'], 'start')).toBe(false);
  });

  it('counts every id pinned in the same write (#449)', () => {
    expect(wouldPause(columns, sidesOf('ABC', '---'), 40, ['B', 'C'], 'start')).toBe(false);
    expect(wouldPause(columns, sidesOf('ABC', '---'), 40, ['A', 'B', 'C'], 'start')).toBe(true);
  });
});

describe('pinSideOf', () => {
  const sides = sidesOf('ABCDE', 's--ee');

  it('gives the ids of the same side', () => {
    expect([...pinSideOf(ids('ABCDE'), sides, 'A')]).toEqual(['A']);
    expect([...pinSideOf(ids('ABCDE'), sides, 'B')]).toEqual(['B', 'C']);
    expect([...pinSideOf(ids('ABCDE'), sides, 'E')]).toEqual(['D', 'E']);
  });

  it('puts unknown ids with the unpinned', () => {
    expect([...pinSideOf(ids('ZBC'), sides, 'B')]).toEqual(['Z', 'B', 'C']);
  });
});

describe('fragmentPin (#264)', () => {
  const layout = pinLayout(columnsOf(4, 6, 10, 3, 5), sidesOf('ABCDE', 'ss-ee'), 100);

  it("sticks a start fragment at its first column's inset, at the edge with its last", () => {
    expect(fragmentPin('A', 'B', layout)).toEqual({
      pin: 'start',
      pinEdge: true,
      insetStart: 0,
      insetEnd: null,
    });
    expect(fragmentPin('A', 'A', layout).pinEdge).toBe(false);
  });

  it("sticks an end fragment at its last column's inset, at the edge with its first", () => {
    expect(fragmentPin('D', 'E', layout)).toEqual({
      pin: 'end',
      pinEdge: true,
      insetStart: null,
      insetEnd: 0,
    });
    expect(fragmentPin('E', 'E', layout)).toMatchObject({ pinEdge: false, insetEnd: 0 });
  });

  it('leaves an unpinned fragment, or one of a paused side, scrolling', () => {
    expect(fragmentPin('C', 'C', layout).pin).toBeNull();
    expect(fragmentPin('A', 'B', NO_PIN_LAYOUT).pin).toBeNull();
  });
});
