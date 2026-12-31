import { takesReference } from './formula-insertion';

/** `|` is the cursor; `{` and `}` are around what is selected. */
function takes(marked: string): boolean {
  const start = marked.search(/[|{]/);
  const text = marked.replace(/[|{}]/g, '');
  const end = marked.includes('}') ? marked.indexOf('}') - 1 : start;
  return takesReference(text, { start, end });
}

describe('where a press writes a reference (#887, D20)', () => {
  it.each([
    '=|',
    '= |',
    '=1 + |',
    '=1 +|',
    '=-|',
    '=(|',
    '=SUM(|)',
    '=MIN([Price], |)',
    '=MIN(1,|',
    '=MIN(1,5; |)',
    '=[Price]1:|',
    '=| + 1',
    '=|, 2',
    '="a" & |',
    '=1 >= |',
  ])('writes in %s', (marked) => {
    expect(takes(marked)).toBe(true);
  });

  it.each([
    '|',
    '|=',
    '|=1',
    '1 + |',
    '=1|',
    '=1 |',
    '=1,5|',
    '=[Price]|',
    '=[Pri|ce]',
    '=[Price]1|',
    '="a|',
    '="a|b"',
    '="a"|',
    '=(1)|',
    '=10%|',
    '=SUM|',
    '=|1',
    '=| [Price]',
    '=|(1)',
    '=|"a"',
    '=|SUM(1)',
    '=[Price]$|',
    '=1 + | !',
  ])('ends the editing in %s', (marked) => {
    expect(takes(marked)).toBe(false);
  });

  it('writes in place of what is selected', () => {
    expect(takes('=1 + {[Prise]} * 2')).toBe(true);
    expect(takes('=1 + {[Prise] * 2}')).toBe(true);
    expect(takes('=1 {+ 2}')).toBe(false);
    expect(takes('{=1 + 2}')).toBe(false);
  });
});
