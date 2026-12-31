import { liftFormula, placeFormula } from './formula-moves';
import { SheetRows } from './sheet-rows';

const rows = new SheetRows(['a', 'b', 'c', 'd"', 'e'], (key) => key);

/** The formula of a row, copied to another one. */
function moved(text: string, from: number | null, to: number | null): string | null {
  return placeFormula(liftFormula(text, from, rows), to, rows);
}

describe('a formula that is copied', () => {
  it.each([
    ['=[n]"a"+1', 2, 3, '=[n]"b"+1'],
    ['=[n]"c"', 2, 3, '=[n]"d"""'],
    ['=SUM([n]"a":[n]"b", [n])', 2, 5, '=SUM([n]"d""":[n]"e", [n])'],
    ['=SUM([n]$"a":[n]"b")', 2, 4, '=SUM([n]$"a":[n]"d""")'],
    ['=[n] * [m]$"a"', 2, 4, '=[n] * [m]$"a"'],
    ['=[n]"a" & "[n]""a"""', 1, 2, '=[n]"b" & "[n]""a"""'],
    ['=[ a]] ]"a"', 1, 2, '=[ a]] ]"b"'],
  ])('%s from %s to %s is %s', (text, from, to, expected) => {
    expect(moved(text, from, to)).toBe(expected);
  });

  it.each([
    ['=[n]"a"', 2, 1],
    ['=[n]"c"', 2, 5],
    ['=[n]"a"', null, 1],
    ['=[n]"a"', 1, null],
  ])('%s from %s to %s has nothing to name', (text, from, to) => {
    expect(moved(text, from, to)).toBeNull();
  });

  it.each([
    [null, 3],
    [3, null],
  ])('names its own row and the fixed ones from %s to %s', (from, to) => {
    expect(moved('=[n]+[n]$"a"', from, to)).toBe('=[n]+[n]$"a"');
  });

  it.each(['=[n]"gone"+1', '=[n]120', '=1+', '=[n', '="', `=${'1'.repeat(3000)}`])(
    '%s stays as it is',
    (text) => {
      expect(moved(text, 1, 3)).toBe(text);
    },
  );

  it('keeps its distances when rows are added before it is placed', () => {
    const lifted = liftFormula('=[n]"a"', 2, rows);
    const more = new SheetRows(['new', ...rows.all], (key) => key);
    expect(placeFormula(lifted, 3, more)).toBe('=[n]"a"');
  });
});
