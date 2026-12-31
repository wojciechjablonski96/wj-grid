import type { PdfLine } from './pdf-lines';

/** The height of the letters in pixels: at 9 points it is 600 dots per inch (#893, D6). */
export const GLYPH_SIZE = 75;

/** A black and white picture, and its place from where the text starts, in pixels. */
export interface GlyphPicture {
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  /** What it has to the left of the start. */
  readonly left: number;
  /** What it has under the line on which letters stand. */
  readonly below: number;
  /** Row by row from the top, each from a new byte; 1 is black. */
  readonly bits: Uint8Array<ArrayBuffer>;
}

/** Around the box that the browser gives, as edges are soft and that of Firefox is too narrow. */
const SPARE_ACROSS = 4;
const SPARE_DOWN = 1;
/** At least half opaque. */
const BLACK = 128;
const OPACITY = 3;
const BYTES_OF_PIXEL = 4;

/** The known drawing has squares of so many pixels, with as many rows and columns of them. */
const SQUARE = 5;
const SQUARES = 6;

const PICTURE_SIGN = /\p{Extended_Pictographic}(?![\u200d\p{Emoji_Modifier}])/gu;

/** Has the browser draw glyphs, on a canvas that is not in the page (#893, D6). */
export class GlyphCanvas {
  private readonly context: CanvasRenderingContext2D;
  private readonly font: string;

  constructor(isBold: boolean) {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!context || !givesTruePixels(context)) {
      throw new Error('wj-grid: this browser does not let the app read what it draws.');
    }
    this.context = context;
    this.font = `${isBold ? 'bold ' : ''}${GLYPH_SIZE}px Helvetica, Arial, sans-serif`;
    this.style();
  }

  /** In pixels. */
  widthOf(glyph: PdfLine): number {
    return this.measure(glyph).width;
  }

  /** None if it has nothing black, as a space. */
  draw(glyph: PdfLine): GlyphPicture | undefined {
    const box = this.measure(glyph);
    const left = Math.ceil(Math.max(0, box.actualBoundingBoxLeft)) + SPARE_ACROSS;
    const right = Math.ceil(Math.max(box.width, box.actualBoundingBoxRight)) + SPARE_ACROSS;
    const above = Math.ceil(Math.max(0, box.actualBoundingBoxAscent)) + SPARE_DOWN;
    const below = Math.ceil(Math.max(0, box.actualBoundingBoxDescent)) + SPARE_DOWN;
    const pixelWidth = left + right;
    const pixelHeight = above + below;

    this.clear(pixelWidth, pixelHeight);
    this.context.direction = directionOf(glyph);
    this.context.fillText(plain(glyph.text), left, above);
    const bits = bitsOf(this.context, pixelWidth, pixelHeight);
    return bits.some((byte) => byte !== 0)
      ? { pixelWidth, pixelHeight, left, below, bits }
      : undefined;
  }

  private measure(glyph: PdfLine): TextMetrics {
    this.context.direction = directionOf(glyph);
    return this.context.measureText(plain(glyph.text));
  }

  private clear(width: number, height: number): void {
    const { canvas } = this.context;
    if (width <= canvas.width && height <= canvas.height) {
      this.context.clearRect(0, 0, width, height);
      return;
    }
    canvas.width = Math.max(width, canvas.width);
    canvas.height = Math.max(height, canvas.height);
    this.style();
  }

  /** A canvas forgets it when it changes size. */
  private style(): void {
    this.context.font = this.font;
    // Also for a text that is read from the right.
    this.context.textAlign = 'left';
  }
}

function directionOf({ isRtl }: PdfLine): CanvasDirection {
  return isRtl ? 'rtl' : 'ltr';
}

/** Emoji in their plain form, where the browser has one: the file has no colours. */
function plain(text: string): string {
  return text.replaceAll('\ufe0f', '').replace(PICTURE_SIGN, '$&\ufe0e');
}

function bitsOf(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  const { data } = context.getImageData(0, 0, width, height);
  const bytesOfRow = Math.ceil(width / 8);
  const bits = new Uint8Array(bytesOfRow * height);
  for (let pixel = 0; pixel < width * height; pixel++) {
    if (data[pixel * BYTES_OF_PIXEL + OPACITY] >= BLACK) {
      const x = pixel % width;
      bits[((pixel - x) / width) * bytesOfRow + (x >> 3)] |= 128 >> (x & 7);
    }
  }
  return bits;
}

/** Some browsers give other pixels to protect their users, so a known drawing is read (D7). */
function givesTruePixels(context: CanvasRenderingContext2D): boolean {
  const side = SQUARE * SQUARES;
  const isBlack = (x: number, y: number): boolean => {
    const [column, row] = [Math.floor(x / SQUARE), Math.floor(y / SQUARE)];
    return (column * column + row) % 3 === 0;
  };
  for (let index = 0; index < SQUARES * SQUARES; index++) {
    const x = (index % SQUARES) * SQUARE;
    const y = Math.floor(index / SQUARES) * SQUARE;
    if (isBlack(x, y)) {
      context.fillRect(x, y, SQUARE, SQUARE);
    }
  }
  const bits = bitsOf(context, side, side);
  const bytesOfRow = Math.ceil(side / 8);
  return Array.from({ length: side * side }, (_, pixel) => pixel).every((pixel) => {
    const x = pixel % side;
    const y = Math.floor(pixel / side);
    const isRead = (bits[y * bytesOfRow + (x >> 3)] & (128 >> (x & 7))) !== 0;
    return isRead === isBlack(x, y);
  });
}
