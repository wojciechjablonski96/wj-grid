import { PdfFonts } from './pdf-fonts';

const line = (text: string) => ({ text, isRtl: false });

describe('the fonts of a PDF', () => {
  const fonts = new PdfFonts();

  it('knows how wide a line is in Helvetica', () => {
    // H 722, i 222, space 278; in bold H 722, i 278.
    expect(fonts.widthOf(line('Hi '), false)).toBeCloseTo((9 * 1222) / 1000);
    expect(fonts.widthOf(line('Hi '), true)).toBeCloseTo((9 * 1278) / 1000);
    expect(fonts.widthOf(line(''), false)).toBe(0);
  });

  it('is as wide as the browser says, for all letters of Western Europe', () => {
    const context = document.createElement('canvas').getContext('2d')!;
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÀÉÑÖßàéñöøœ€';
    for (const isBold of [false, true]) {
      // Only where the machine has the font, or one made with the same widths.
      context.font = `${isBold ? 'bold ' : ''}1000px Arial, "Liberation Sans", Helvetica`;
      const wrong = [...letters].filter((letter) => {
        const width = (fonts.widthOf(line(letter), isBold) / 9) * 1000;
        return Math.abs(width - context.measureText(letter).width) > 2;
      });
      expect(wrong).toEqual([]);
    }
  });

  it('writes a line in codes, so that no sign is a command', () => {
    expect(fonts.show(line('a)\\'), false, 9)).toBe('/F0 9 Tf <61295c> Tj');
    expect(fonts.show(line('€'), true, 14)).toBe('/F1 14 Tf <80> Tj');
  });

  it('has the narrow space and the minus sign that numbers have', () => {
    expect(fonts.show(line('−1\u202f0\u00a0€'), false, 9)).toBe('/F0 9 Tf <8131a030a080> Tj');
  });

  it('leaves out the mark that some dates and prices start with', () => {
    expect(fonts.show(line('\u200e12'), false, 9)).toBe('/F0 9 Tf <3132> Tj');
    expect(fonts.widthOf(line('\u200e12'), false)).toBe(fonts.widthOf(line('12'), false));
    // One space where it was between two, none at the ends; a no-break one stays.
    expect(fonts.show(line('\u200e 1 \u200e 2\u00a0 \u200e'), false, 9)).toBe(
      '/F0 9 Tf <312032a0> Tj',
    );
  });

  it('cannot write other texts yet', () => {
    expect(() => fonts.widthOf(line('Łódź'), false)).toThrow('wj-grid: ');
    expect(() => fonts.widthOf({ text: '12', isRtl: true }, false)).toThrow('wj-grid: ');
  });
});
