import { inTheirParagraph } from './pdf-line-context';
import { paragraphsOf } from './pdf-lines';

const MARKS = /[\u200e\u200f\u061c]/g;

/** The characters of each line as they are seen from left to right, spaces and marks aside. */
function seenIn(parent: HTMLElement): readonly string[] {
  return Array.from(parent.querySelectorAll('span'), (span) => {
    const node = span.firstChild as Text;
    const places = Array.from(node.data, (character, index) => {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      return { character, left: range.getBoundingClientRect().left };
    });
    return places
      .filter(({ character }) => character.replace(MARKS, '').trim() !== '')
      .sort((a, b) => a.left - b.left)
      .map(({ character }) => character)
      .join('');
  });
}

function blockOf(isRtl: boolean, lines: readonly string[]): HTMLElement {
  const block = document.createElement('div');
  block.dir = isRtl ? 'rtl' : 'ltr';
  // So narrow that it breaks wherever it may: between the lines, and not in them.
  block.style.width = '1px';
  for (const line of lines) {
    const span = document.createElement('span');
    span.style.whiteSpace = 'nowrap';
    span.textContent = line;
    block.append(span, ' ');
  }
  document.body.append(block);
  return block;
}

/** One paragraph of the browser, broken in these lines. */
function together(lines: readonly string[], isRtl: boolean): readonly string[] {
  const block = blockOf(isRtl, lines);
  const seen = seenIn(block);
  block.remove();
  return seen;
}

/** Each line as a paragraph of its own, as it is drawn in the file. */
function apart(lines: readonly string[], isRtl: boolean): readonly string[] {
  return inTheirParagraph(lines, isRtl).flatMap((line) => together([line], isRtl));
}

describe('the lines of a paragraph, each drawn alone', () => {
  it.each([
    // The numbers after an Arabic letter, a Hebrew one and a Latin one.
    ['الفترة من', '10-20'],
    ['الفترة من', '10 - 20', '30 - 40'],
    ['שלום', '10 - 20'],
    ['שלום abc', '10 - 20'],
    ['abc الفترة', '10-20'],
    ['abc שלום', '10 - 20 abc'],
    ['abc שלום', '10 - 20'],
    // The signs at the end, or alone, between two letters of a direction.
    ['abc שלום!', 'עולם'],
    ['abc שלום!', '12'],
    ['abc שלום!', 'def'],
    ['שלום abc!', 'def'],
    ['שלום abc!', '12'],
    ['שלום abc ❤️', '12'],
    ['שלום abc!', '۱۲'],
    ['שלום abc ٢٠ 12 -', 'def'],
    ['שלום abc!', '٢٠'],
    ['שלום abc!', 'עולם'],
    ['שלום abc', '(!', 'def'],
    ['abc שלום', '(!', 'עולם'],
    ['abc', '10 - 20!', 'def'],
  ])('have the order that they have in it: %s | %s', (...lines) => {
    const { isRtl } = paragraphsOf(lines.join(' '))[0];
    expect(apart(lines, isRtl)).toEqual(together(lines, isRtl));
  });

  // Not compared with the browser: WebKit puts this sign on the other side than Unicode asks for.
  it('have a sign between Arabic numbers in the order of the numbers', () => {
    expect(inTheirParagraph(['٢٠٢٥ -', '٢٠٢٦'], false)).toEqual(['٢٠٢٥ -\u200f', '٢٠٢٦']);
  });

  it('stay as they are where nothing before or after them counts', () => {
    for (const lines of [['abc!', '10 - 20', '(def)'], ['Łódź', '12'], ['abc שלום!'], ['']]) {
      expect(inTheirParagraph(lines, false)).toEqual(lines);
    }
    for (const lines of [
      ['שלום', 'עולם', '10'],
      ['محمد', 'علي'],
    ]) {
      expect(inTheirParagraph(lines, true)).toEqual(lines);
    }
  });

  it('stay as they are with an isolate, whose letters do not count outside', () => {
    const lines = ['abc \u2067שלום\u2069', '10 - 20'];
    expect(inTheirParagraph(lines, false)).toEqual(lines);
    expect(apart(lines, false)[1]).toBe(together(lines, false)[1]);
  });
});
