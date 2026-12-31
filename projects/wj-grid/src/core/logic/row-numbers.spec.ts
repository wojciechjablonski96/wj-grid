import { GroupFooter } from './group-footer';
import { GroupGap } from './group-gap';
import { type DataItem, GroupRow, shownItems } from './group-rows';
import { numberWidth, rowNumbers } from './row-numbers';

/** A group with these rows here; `count` when a server says how many there are. */
function group(
  name: string,
  rows: readonly string[],
  { parent = null, count }: { parent?: GroupRow<string> | null; count?: number } = {},
): GroupRow<string> {
  const sent =
    count === undefined
      ? undefined
      : { count, label: null, totals: null, isComplete: rows.length >= count };
  return new GroupRow({ path: name }, 'column', name, parent, rows, sent);
}

/** A row of no tree has nothing under it. */
const FLAT = { isContext: () => false, countUnder: () => 0 };

const numbersOf = (items: readonly DataItem<string>[]): unknown => rowNumbers(items, FLAT);

describe('rowNumbers (#883, D2 and D10)', () => {
  describe('in groups', () => {
    const wardA = group('A', ['a1', 'a2']);
    const wardB = group('B', ['b1', 'b2', 'b3']);
    const wardC = group('C', ['c1']);
    const wards = [wardA, wardB, wardC];

    it('counts the rows, and gives group rows no number', () => {
      expect(numbersOf(shownItems(wards, () => true))).toEqual({
        numbers: [null, 1, 2, null, 3, 4, 5, null, 6],
        last: 6,
      });
    });

    it('goes on after a closed group as if it were open', () => {
      expect(numbersOf(shownItems(wards, (ward) => ward !== wardB))).toEqual({
        numbers: [null, 1, 2, null, null, 6],
        last: 6,
      });
    });

    it('knows the last position with every group closed', () => {
      expect(numbersOf(wards)).toEqual({ numbers: [null, null, null], last: 6 });
    });

    it('gives footers no number', () => {
      const footerOf = (ward: GroupRow<string>): GroupFooter<string>[] => [
        new GroupFooter({ path: `${ward.key.path}-footer` }, ward),
      ];
      expect(numbersOf(shownItems([wardA, wardC], () => true, footerOf))).toEqual({
        numbers: [null, 1, 2, null, null, 3, null],
        last: 3,
      });
    });

    it('counts closed groups in open ones, and open ones in those that follow', () => {
      const outer = group('outer', ['x1', 'x2', 'y1']);
      const closed = group('x', ['x1', 'x2'], { parent: outer });
      const open = group('y', ['y1'], { parent: outer });
      outer.groups = [closed, open];
      const items = shownItems([outer, wardA], (ward) => ward !== closed);

      expect(numbersOf(items)).toEqual({ numbers: [null, null, null, 3, null, 4, 5], last: 5 });
    });

    it('goes on after the rows that a server has still to send', () => {
      const partial = group('A', ['a1', 'a2'], { count: 50 });
      const gapOf = (ward: GroupRow<string>): GroupGap<string>[] =>
        ward === partial ? [new GroupGap({ path: 'gap' }, ward)] : [];
      const items = shownItems([partial, group('B', ['b1'], { count: 1 })], () => true, gapOf);

      expect(numbersOf(items)).toEqual({ numbers: [null, 1, 2, null, null, 51], last: 51 });
    });

    it('takes the rows here when they are more than the count, as while a group is read again', () => {
      const shrunk = group('A', ['a1', 'a2', 'a3'], { count: 1 });
      const next = group('B', ['b1'], { count: 1 });

      expect(numbersOf(shownItems([shrunk, next], () => true))).toEqual({
        numbers: [null, 1, 2, 3, null, 4],
        last: 4,
      });
      expect(numbersOf(shownItems([shrunk, next], (ward) => ward === next))).toEqual({
        numbers: [null, null, 4],
        last: 4,
      });
    });

    it('never gives a number twice when the counts of a server do not add up', () => {
      const outer = group('outer', [], { count: 1 });
      outer.groups = [group('x', [], { parent: outer, count: 5 })];
      const next = group('B', ['b1'], { count: 1 });

      expect(numbersOf(shownItems([outer, next], (ward) => ward !== outer.groups[0]))).toEqual({
        numbers: [null, null, null, 6],
        last: 6,
      });
    });
  });

  describe('in a tree', () => {
    it('goes on after a closed row with the ones under it', () => {
      const under: Readonly<Record<string, number>> = { boss: 100 };
      const numbers = rowNumbers(['first', 'boss', 'last'], {
        isContext: () => false,
        countUnder: (row) => under[row] ?? 0,
      });
      expect(numbers).toEqual({ numbers: [1, 2, 103], last: 103 });
    });

    it('gives no number to a row that is there only for those under it', () => {
      const numbers = rowNumbers(['context', 'match', 'closed context', 'last'], {
        isContext: (row) => row.includes('context'),
        countUnder: (row) => (row === 'closed context' ? 3 : 0),
      });
      expect(numbers).toEqual({ numbers: [null, 1, null, 5], last: 5 });
    });
  });

  it('has nothing to number without rows', () => {
    expect(numbersOf([])).toEqual({ numbers: [], last: 0 });
  });
});

describe('numberWidth (#883, D4)', () => {
  const rounded = (largest: string): number => Number(numberWidth(largest).toFixed(3));

  const widths = (locale: string): readonly number[] => {
    const { format } = new Intl.NumberFormat(locale);
    return [0, 9, 99, 999, 1_000_000].map((largest) => rounded(format(largest)));
  };

  it('has room for the largest number, and never less than a target', () => {
    expect(widths('en')).toEqual([3, 3, 3, 3.45, 7.35]);
    expect(widths('it')).toEqual([3, 3, 3, 3.45, 7.35]);
  });

  it('has room for the separator too', () => {
    expect(rounded('1000')).toBe(4.1);
    expect(rounded('1,000')).toBe(4.75);
  });
});
