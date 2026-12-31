import { type LineGlyphs, LineCutter, withoutLeftToRightMarks } from './pdf-line-kinds';
import { paragraphsOf } from './pdf-lines';

const cutter = new LineCutter();
/** As a line of its own, so its direction is that of its first letter. */
const cut = (text: string): LineGlyphs => cutter.glyphsOf(paragraphsOf(text)[0]);
const whole = (text: string, isRtl = paragraphsOf(text)[0].isRtl): LineGlyphs => ({
  texts: [text],
  isRtl,
  isWhole: true,
});

describe('the glyphs of a drawn line', () => {
  it('are its letters, where these stand alone', () => {
    expect(cut('Łódź').texts).toEqual(['Ł', 'ó', 'd', 'ź']);
    expect(cut('Ωω 1!').texts).toEqual(['Ω', 'ω', ' ', '1', '!']);
    expect(cut('東京ー').texts).toEqual(['東', '京', 'ー']);
    expect(cut('서울').texts).toEqual(['서', '울']);
    expect(cut('Łódź').isWhole).toBe(false);
  });

  it('have the marks of their letters', () => {
    expect(cut('Ł\u0301a').texts).toEqual(['Ł\u0301', 'a']);
    expect(cut('น้ำ').texts).toEqual(['น้ำ']);
    expect(cut('👩‍💻🇮🇹1️⃣').texts).toEqual(['👩‍💻', '🇮🇹', '1️⃣']);
  });

  it('are its words, where a letter joins the next one or changes place', () => {
    expect(cut('हिन्दी भाषा').texts).toEqual(['हिन्दी', ' ', 'भाषा']);
    expect(cut('Łódź हिन्दी').texts).toEqual(['Łódź', ' ', 'हिन्दी']);
  });

  it('are found at once, also after many digits and signs', () => {
    const start = performance.now();
    expect(cut(`${'1 - '.repeat(500)}हिन्दी`).texts).toHaveLength(2001);
    expect(performance.now() - start).toBeLessThan(100);
  });

  it('are one, where a word has more characters than a glyph may stand for', () => {
    const khmer = 'ស្ត្រី'.repeat(50);
    expect(cut(`${khmer} a`)).toEqual(whole(`${khmer} a`));
    expect(cut('م'.repeat(257))).toEqual(whole('م'.repeat(257)));
    expect(cut('م'.repeat(256)).isWhole).toBe(false);
  });

  it('go from the right where all letters do', () => {
    expect(cut('שלום עולם').texts).toEqual([...'םלוע םולש']);
    expect(cut('שָׁלוֹם').texts).toEqual(['ם', 'וֹ', 'ל', 'שָׁ']);
    expect(cut('محمد علي').texts).toEqual(['علي', ' ', 'محمد']);
    // Everyday Persian, with a mark that parts two letters.
    expect(cut('می\u200cخواهم').texts).toEqual(['می\u200cخواهم']);
    expect(cut('שלום')).toMatchObject({ isRtl: true, isWhole: false });
  });

  it('are one, where only the browser knows the order', () => {
    for (const text of [
      'שלום abc',
      'abc שלום',
      'שלום 12',
      'שלום!',
      'محمد (علي)',
      '\u200f1,234.50 ₪',
      '\u061c-٥',
      '\u2067abc\u2069 Ł',
      'a\u202eb',
      '٢٠٢٥ - ٢٠٢٦',
      '٣ / ١٢',
      '٥٠٪',
      '(٢٠)',
      '٢٠..٢٠',
      '12 ؟ 13',
    ]) {
      expect(cut(text)).toEqual(whole(text));
    }
  });

  it('are one in a paragraph from right to left, but for a line of its letters', () => {
    const glyphsOf = (text: string) => cutter.glyphsOf({ text, isRtl: true });
    expect(glyphsOf('abc')).toEqual(whole('abc', true));
    expect(glyphsOf('12')).toEqual(whole('12', true));
    expect(glyphsOf('שלום').isWhole).toBe(false);
  });

  it('are the letters of dates and numbers in Arabic digits', () => {
    for (const text of ['٢٠٢٥/١٢/٣١', '١٬٢٣٤٫٥٠', '١٢:٣٠', '۱۲ - ۱۳']) {
      expect(cut(text)).toEqual({ texts: [...text], isRtl: false, isWhole: false });
    }
  });

  it('do not have the mark from left to right, which has done its work', () => {
    expect(cut('\u200eŁ \u200e a').texts).toEqual(['Ł', ' ', 'a']);
    expect(cut('\u200e हिन्दी').texts).toEqual(['हिन्दी']);
  });
});

describe('a text without the marks from left to right', () => {
  it('has one space where one was between two, and none at the ends', () => {
    expect(withoutLeftToRightMarks('\u200e 1 \u200e 2\u00a0 \u200e')).toBe('1 2\u00a0');
    expect(withoutLeftToRightMarks('1  2')).toBe('1  2');
  });
});
