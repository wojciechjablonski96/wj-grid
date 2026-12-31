import type { Pause } from './pause';
import { hexUnits, type PdfFile, ref } from './pdf-file';
import { GLYPH_SIZE, GlyphCanvas, type GlyphPicture } from './pdf-glyph-canvas';
import type { PdfLine } from './pdf-lines';
import { onScreen } from './pdf-screen-order';

/** A code is one byte, and the last one is for `LETTER_M`. */
const GLYPHS_OF_FONT = 255;
/**
 * Poppler and Xpdf take the size of such a font from its "m", or else from any glyph. That may be
 * a whole line, and then they mix the lines around it. This one is never shown.
 */
const LETTER_M = { name: 'm', width: 0.6 * GLYPH_SIZE };
/** The most that a list of a `ToUnicode` may have. */
const TEXTS_OF_LIST = 100;
/** The most that `ToUnicode` may have for a glyph. */
const MOST_UNITS = 256;
/** For readers: the font has signs of its own. */
const SYMBOLIC = 4;

interface Glyph extends PdfLine {
  /** In pixels. */
  readonly width: number;
  /** Among those that are on a sheet, in the order in which they came; none before that. */
  number?: number;
}

/** A font whose glyphs the browser draws, each once (#893, D6). */
export class DrawnFont {
  /** By their direction and text. */
  private readonly glyphs = new Map<string, Glyph>();
  private readonly shown: Glyph[] = [];
  private canvas?: GlyphCanvas;

  /** `name` is that of its fonts in the file, which a number follows. */
  constructor(
    private readonly name: string,
    private readonly isBold: boolean,
  ) {}

  /** For letters as high as 1. */
  widthOf(texts: readonly string[], isRtl: boolean): number {
    return texts.reduce((sum, text) => sum + this.glyphOf(text, isRtl).width, 0) / GLYPH_SIZE;
  }

  /** The commands that show glyphs one after the other. */
  show(texts: readonly string[], isRtl: boolean, size: number): string {
    let font = -1;
    let commands = '';
    for (const text of texts) {
      const number = this.numberOf(this.glyphOf(text, isRtl));
      const nextFont = Math.floor(number / GLYPHS_OF_FONT);
      if (nextFont !== font) {
        commands += `${font < 0 ? '' : '> Tj '}/${this.name}${nextFont} ${size} Tf <`;
        font = nextFont;
      }
      commands += hexCode(number % GLYPHS_OF_FONT);
    }
    return commands && `${commands}> Tj`;
  }

  /** Draws all that is on a sheet; gives the names of the fonts and their objects. */
  async write(file: PdfFile, pause: Pause): Promise<string> {
    let entries = '';
    for (let from = 0; from < this.shown.length; from += GLYPHS_OF_FONT) {
      const glyphs = this.shown.slice(from, from + GLYPHS_OF_FONT);
      const name = `${this.name}${from / GLYPHS_OF_FONT}`;
      entries += `/${name} ${ref(await this.writeFont(file, name, glyphs, pause))}`;
    }
    return entries;
  }

  private glyphOf(text: string, isRtl: boolean): Glyph {
    const key = `${isRtl ? '<' : '>'}${text}`;
    const known = this.glyphs.get(key);
    if (known) {
      return known;
    }
    const glyph = { text, isRtl, width: this.canvasOf().widthOf({ text, isRtl }) };
    this.glyphs.set(key, glyph);
    return glyph;
  }

  private numberOf(glyph: Glyph): number {
    glyph.number ??= this.shown.push(glyph) - 1;
    return glyph.number;
  }

  /** Only a table that needs it asks the browser for one. */
  private canvasOf(): GlyphCanvas {
    this.canvas ??= new GlyphCanvas(this.isBold);
    return this.canvas;
  }

  private async writeFont(
    file: PdfFile,
    name: string,
    glyphs: readonly Glyph[],
    pause: Pause,
  ): Promise<number> {
    const pictures: string[] = [];
    const drawings: string[] = [];
    for (const [code, glyph] of glyphs.entries()) {
      const picture = this.canvasOf().draw(glyph);
      if (picture) {
        pictures.push(`/i${code} ${ref(await writePicture(file, picture))}`);
      }
      const drawing = file.reserve();
      await file.setStream(drawing, drawingOf(glyph, picture, `i${code}`));
      drawings.push(`/g${code} ${ref(drawing)}`);
      await pause.ifDue();
    }
    const letterM = file.reserve();
    await file.setStream(letterM, `${LETTER_M.width} 0 d0`);
    drawings.push(`/${LETTER_M.name} ${ref(letterM)}`);
    const texts = file.reserve();
    await file.setStream(texts, textsOf(glyphs));

    const descriptor = file.add(
      `<</Type/FontDescriptor/FontName/${this.isBold ? 'Drawn-Bold' : 'Drawn'}` +
        `/Flags ${SYMBOLIC}/FontWeight ${this.isBold ? 700 : 400}/ItalicAngle 0>>`,
    );
    const names = glyphs.map((_, code) => `/g${code}`).join('');
    const widths = glyphs.map(({ width }) => width.toFixed(2)).join(' ');
    const pixel = (1 / GLYPH_SIZE).toFixed(6);
    return file.add(
      `<</Type/Font/Subtype/Type3/Name/${name}/FontBBox[0 0 0 0]` +
        `/FontMatrix[${pixel} 0 0 ${pixel} 0 0]/FontDescriptor ${ref(descriptor)}` +
        `/FirstChar 0/LastChar ${glyphs.length}/Widths[${widths} ${LETTER_M.width}]` +
        `/Encoding<</Type/Encoding/Differences[0${names}/${LETTER_M.name}]>>` +
        `/CharProcs<<${drawings.join('')}>>/Resources<</XObject<<${pictures.join('')}>>>>` +
        `/ToUnicode ${ref(texts)}>>`,
    );
  }
}

async function writePicture(
  file: PdfFile,
  { pixelWidth, pixelHeight, bits }: GlyphPicture,
): Promise<number> {
  const id = file.reserve();
  await file.setStream(
    id,
    bits,
    `/Type/XObject/Subtype/Image/ImageMask true/Decode[1 0]/BitsPerComponent 1` +
      `/Width ${pixelWidth}/Height ${pixelHeight}`,
  );
  return id;
}

/** The commands of a glyph: how far the next one is, its box and its picture, in pixels. */
function drawingOf(
  { width }: Glyph,
  picture: GlyphPicture | undefined,
  pictureName: string,
): string {
  if (!picture) {
    return `${width.toFixed(2)} 0 0 0 0 0 d1`;
  }
  const { pixelWidth, pixelHeight, left, below } = picture;
  const box = `${-left} ${-below} ${pixelWidth - left} ${pixelHeight - below}`;
  const place = `${pixelWidth} 0 0 ${pixelHeight} ${-left} ${-below}`;
  return `${width.toFixed(2)} 0 ${box} d1\nq ${place} cm /${pictureName} Do Q`;
}

/** What each glyph stands for (`ToUnicode`), so that the text can be found and copied. */
function textsOf(glyphs: readonly Glyph[]): string {
  const lines = glyphs.map(({ text, isRtl }, code) => {
    return `<${hexCode(code)}> <${hexUnits(shortened(onScreen(text, isRtl)))}>`;
  });
  const lists: string[] = [];
  for (let from = 0; from < lines.length; from += TEXTS_OF_LIST) {
    const list = lines.slice(from, from + TEXTS_OF_LIST);
    lists.push(`${list.length} beginbfchar\n${list.join('\n')}\nendbfchar\n`);
  }
  return (
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
    '/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n' +
    '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
    `1 begincodespacerange\n<00> <FF>\nendcodespacerange\n${lists.join('')}` +
    'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
  );
}

/** Not in the middle of a character of two units. */
function shortened(text: string): string {
  if (text.length <= MOST_UNITS) {
    return text;
  }
  return text.slice(0, MOST_UNITS).replace(/[\ud800-\udbff]$/, '');
}

function hexCode(code: number): string {
  return code.toString(16).padStart(2, '0');
}
