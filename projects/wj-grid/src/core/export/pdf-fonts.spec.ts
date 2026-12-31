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

  it('gives other letters to a font that the browser draws', () => {
    expect(fonts.show(line('ŁódŁ'), false, 9)).toBe('/R0 9 Tf <00010200> Tj');
    expect(fonts.show(line('Ł'), true, 14)).toBe('/B0 14 Tf <00> Tj');
    expect(fonts.widthOf(line('ŁŁ'), false)).toBeCloseTo(2 * fonts.widthOf(line('Ł'), false));
  });

  it('gives the exact text of a line that only the browser can order', () => {
    expect(fonts.show({ text: 'א1', isRtl: true }, false, 9)).toBe(
      '/Span<</ActualText<FEFF05d00031>>>BDC /R0 9 Tf <03> Tj EMC',
    );
  });
});
