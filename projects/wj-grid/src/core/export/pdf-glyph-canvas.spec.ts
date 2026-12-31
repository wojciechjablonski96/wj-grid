import { GlyphCanvas, type GlyphPicture } from './pdf-glyph-canvas';

const isBlack = ({ bits, pixelWidth }: GlyphPicture, x: number, y: number): boolean => {
  const bytes = Math.ceil(pixelWidth / 8);
  return (bits[y * bytes + (x >> 3)] & (128 >> (x & 7))) !== 0;
};

const blackColumns = (picture: GlyphPicture): readonly number[] =>
  Array.from({ length: picture.pixelWidth }, (_, x) => x).filter((x) =>
    Array.from({ length: picture.pixelHeight }, (_, y) => y).some((y) => isBlack(picture, x, y)),
  );

/** What a browser that hides its fonts does with the pixels it gives. */
function changePixels(change: (value: number, index: number) => number): void {
  const read = CanvasRenderingContext2D.prototype.getImageData;
  vi.spyOn(CanvasRenderingContext2D.prototype, 'getImageData').mockImplementation(function (
    this: CanvasRenderingContext2D,
    ...place
  ) {
    const image = read.apply(this, place);
    image.data.forEach((value, index) => {
      image.data[index] = change(value, index);
    });
    return image;
  });
}

describe('the canvas of the glyphs', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives the picture of a letter, around the place where it starts', () => {
    const picture = new GlyphCanvas(false).draw({ text: 'Ł', isRtl: false })!;
    const columns = blackColumns(picture);

    // A letter is about 54 pixels high, at 75 for the font.
    expect(picture.pixelHeight).toBeGreaterThan(50);
    expect(picture.pixelHeight).toBeLessThan(80);
    expect(picture.left).toBeGreaterThan(0);
    expect(picture.below).toBeGreaterThan(0);
    expect(columns.length).toBeGreaterThan(20);
    // Nothing is cut at the sides.
    expect(columns[0]).toBeGreaterThan(0);
    expect(columns.at(-1)).toBeLessThan(picture.pixelWidth - 1);
  });

  it('has no picture of a space', () => {
    expect(new GlyphCanvas(false).draw({ text: ' ', isRtl: true })).toBeUndefined();
  });

  it('is wider for more text, and in bold', () => {
    const [regular, bold] = [new GlyphCanvas(false), new GlyphCanvas(true)];
    const word = { text: 'Łódź', isRtl: false };
    expect(regular.widthOf(word)).toBeGreaterThan(regular.widthOf({ text: 'Ł', isRtl: false }));
    expect(blackColumns(bold.draw(word)!).length).not.toBe(
      blackColumns(regular.draw(word)!).length,
    );
  });

  it('draws a line whole that mixes directions', () => {
    const canvas = new GlyphCanvas(false);
    const line = { text: 'שלום abc שלום 12 Ł', isRtl: true };
    const picture = canvas.draw(line)!;
    const columns = blackColumns(picture);
    // Placed by its left side, although it is read from the right.
    expect(picture.left).toBeLessThan(20);
    expect(picture.pixelWidth).toBeLessThan(canvas.widthOf(line) * 1.1);
    expect(columns.at(-1)! - columns[0]).toBeGreaterThan(canvas.widthOf(line) * 0.95);
  });

  it('draws the shape of an emoji', () => {
    const picture = new GlyphCanvas(false).draw({ text: '⭐️', isRtl: false })!;
    expect(blackColumns(picture).length).toBeGreaterThan(20);
  });

  it('refuses a browser that gives false pixels', () => {
    const refusal = 'wj-grid: ';
    changePixels(() => 255);
    expect(() => new GlyphCanvas(false)).toThrow(refusal);
    vi.restoreAllMocks();
    changePixels(() => 0);
    expect(() => new GlyphCanvas(false)).toThrow(refusal);
    vi.restoreAllMocks();
    changePixels((_, index) => (index * 7919) % 256);
    expect(() => new GlyphCanvas(false)).toThrow(refusal);
  });

  it('takes the pixels of one that changes only their lowest bit', () => {
    const line = { text: 'Ł', isRtl: false };
    const exact = new GlyphCanvas(false).draw(line);
    changePixels((value, index) => value ^ (index % 3 === 0 ? 1 : 0));
    const noisy = new GlyphCanvas(false).draw(line)!;
    expect(noisy.pixelWidth).toBe(exact!.pixelWidth);
    expect(blackColumns(noisy)).toEqual(blackColumns(exact!));
  });
});
