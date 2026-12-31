import { LineBreaker, type LineWidth, paragraphsOf } from './pdf-lines';

/** Each character is a point wide, two in bold. */
const widthOf: LineWidth = ({ text }, isBold) => [...text].length * (isBold ? 2 : 1);

const linesOf = (text: string, width: number, locale = 'en', isBold = false): readonly string[] =>
  new LineBreaker(locale, widthOf).linesOf(text, width, isBold).map((line) => line.text);

const paragraphs = (text: string): readonly string[] => paragraphsOf(text).map((each) => each.text);

const isRtl = (text: string): boolean => paragraphsOf(text)[0].isRtl;

describe('the paragraphs of a text', () => {
  it('end at each kind of line break', () => {
    expect(paragraphs('a\r\nb\rc\nd\u2028e\u2029f')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('are there also when they are empty', () => {
    expect(paragraphs('')).toEqual(['']);
    expect(paragraphs('a\n\nb\n')).toEqual(['a', '', 'b', '']);
  });

  it('have single spaces, none at the ends', () => {
    expect(paragraphs(' \ta \t\f  b\u3000 ')).toEqual(['a b']);
  });

  it('keep the spaces that do not break', () => {
    expect(paragraphs('1\u202f000\u00a0€ \u00a0 x')).toEqual(['1\u202f000\u00a0€ \u00a0 x']);
  });

  it('have nothing that cannot be seen', () => {
    expect(paragraphs('co\u00adop\u200b\ufeff\u0000\u0007\u0085 \u200b x')).toEqual(['coop x']);
  });

  it('have a sign in place of half a character', () => {
    expect(paragraphs('a\ud83d b\ude00 😀')).toEqual(['a\ufffd b\ufffd 😀']);
  });
});

describe('the direction of a paragraph', () => {
  it('is that of its first letter', () => {
    expect(isRtl('12 abc שלום')).toBe(false);
    expect(isRtl('12 שלום abc')).toBe(true);
    expect(isRtl('مرحبا')).toBe(true);
  });

  it('is that of a mark before it', () => {
    expect(isRtl('\u200f12')).toBe(true);
    expect(isRtl('\u061c-5')).toBe(true);
    expect(isRtl('\u200eשלום')).toBe(false);
  });

  it('is not that of an isolate', () => {
    expect(isRtl('\u2068שלום \u2067ש\u2069 ש\u2069 abc')).toBe(false);
    expect(isRtl('\u2069 שלום')).toBe(true);
    expect(isRtl('\u2068שלום')).toBe(false);
  });

  it('is from left to right without any letter', () => {
    expect(isRtl('3 / 12')).toBe(false);
    expect(isRtl('−5')).toBe(false);
    expect(isRtl('٣ / ١٢')).toBe(false);
  });

  it('is of each paragraph, and of all its lines', () => {
    const lines = new LineBreaker('en', widthOf).linesOf('שלום abc\nabc', 4, false);
    expect(lines).toEqual([
      { text: 'שלום', isRtl: true },
      { text: 'abc', isRtl: true },
      { text: 'abc', isRtl: false },
    ]);
  });
});

describe('the lines of a text', () => {
  it('are as long as they can be', () => {
    expect(linesOf('one two three four', 8)).toEqual(['one two', 'three', 'four']);
    expect(linesOf('one two', 7)).toEqual(['one two']);
  });

  it('are one at least', () => {
    expect(linesOf('', 10)).toEqual(['']);
  });

  it('count bold as wider', () => {
    expect(linesOf('one two', 7, 'en', true)).toEqual(['one', 'two']);
  });

  it('fit in spite of a rounding error', () => {
    expect(linesOf('12345', 4.995)).toEqual(['12345']);
  });

  it('keep signs with their words', () => {
    expect(linesOf('well (one), two-three. "Four"!', 9)).toEqual([
      'well',
      '(one),',
      'two-three',
      '. "Four"!',
    ]);
  });

  it('do not end at a space that does not break', () => {
    expect(linesOf('about 10\u00a0kg of it', 9)).toEqual(['about', '10\u00a0kg of', 'it']);
  });

  it('cut a word that is too long, on lines of its own', () => {
    expect(linesOf('an abcdefghijkl it', 5)).toEqual(['an', 'abcde', 'fghij', 'kl it']);
    expect(linesOf('abcde fghij', 5)).toEqual(['abcde', 'fghij']);
  });

  it('do not part a letter from its marks', () => {
    expect(linesOf('e\u0301e\u0301e\u0301', 3)).toEqual(['e\u0301', 'e\u0301', 'e\u0301']);
    expect(linesOf('👩‍👩‍👧👩‍👩‍👧', 1)).toEqual(['👩‍👩‍👧', '👩‍👩‍👧']);
  });

  it('may end between two words of Chinese, Japanese or Thai', () => {
    expect(linesOf('北京大学生活动中心', 5, 'zh').length).toBe(2);
    expect(linesOf('สวัสดีชาวโลก', 8, 'th')).toEqual(['สวัสดี', 'ชาวโลก']);
  });

  it('may end after a closing sign, never before it', () => {
    expect(linesOf('你好。世界', 3, 'zh')).toEqual(['你好。', '世界']);
    expect(linesOf('「你好。」世界', 5, 'zh')).toEqual(['「你好。」', '世界']);
    expect(linesOf('你好。', 2, 'zh')).toEqual(['你好', '。']);
  });

  it('do not start with what closes a quotation, or with a space', () => {
    expect(linesOf('他说“好。”然后', 6, 'zh')).toEqual(['他说“好。”', '然后']);
    expect(linesOf('one two。\u00a0go', 8)).toEqual(['one', 'two。\u00a0go']);
  });

  it('may be more than a call takes arguments', () => {
    expect(linesOf('x'.repeat(200_000), 1).length).toBe(200_000);
  });

  it('are never wider than a canvas can be', () => {
    expect(linesOf('x'.repeat(4000), 9000).map((line) => line.length)).toEqual([3800, 200]);
  });
});
