import { LEGEND_MARK_SIZE } from '../logic/chart-legend';
import type { PictureLayout, PictureTextKind } from '../logic/chart-picture-layout';
import type { ChartDrawing, ChartMark, ChartText } from '../logic/chart-shapes';

/** Sharp on the screens with two pixels for each px of the page. */
const MOST_SCALE = 2;
/** Some phones make no canvas of more. */
const MOST_PIXELS = 16_000_000;
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/** How a path is painted; `none` for what it has not. */
export interface PicturePaint {
  readonly fill: string;
  readonly stroke: string;
  readonly width: number;
}

/** How a text is written. */
export interface PictureWriting {
  readonly font: string;
  readonly color: string;
}

/** The drawing, and how it looks on the page. */
export interface PictureLook {
  /** The page of the chart. */
  readonly document: Document;
  readonly drawing: ChartDrawing;
  readonly background: string;
  /** That of the texts of the drawing. */
  readonly writing: PictureWriting;
  readonly grid: PicturePaint;
  readonly zeroLine: PicturePaint;
  /** That of a mark, of the legend too. */
  paintOf(mark: Pick<ChartMark, 'paint' | 'color'>): PicturePaint;
  /** That of the texts around the drawing. */
  writingOf(kind: PictureTextKind): PictureWriting;
}

/** A PNG of a chart (#891, D18). `null` when the browser has no room for it. */
export function paintPicture(layout: PictureLayout, look: PictureLook): Promise<Blob | null> {
  const { width, height } = layout;
  const scale = Math.min(MOST_SCALE, Math.sqrt(MOST_PIXELS / (width * height)));
  const canvas = look.document.createElement('canvas');
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  const context = canvas.getContext('2d');
  if (!context) {
    return Promise.resolve(null);
  }
  context.scale(scale, scale);
  context.fillStyle = look.background;
  context.fillRect(0, 0, width, height);
  paintWords(context, layout, look);
  context.translate(layout.drawing.x, layout.drawing.y);
  paintDrawing(context, look);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** The title and the legend. */
function paintWords(
  context: CanvasRenderingContext2D,
  { texts, marks }: PictureLayout,
  look: PictureLook,
): void {
  texts.forEach((text) => paintText(context, text, look.writingOf(text.kind)));
  marks.forEach(({ path, color, x, y, size }) => {
    context.save();
    context.translate(x, y);
    context.scale(size / LEGEND_MARK_SIZE, size / LEGEND_MARK_SIZE);
    paintPath(context, path, look.paintOf({ paint: 'fill', color }));
    context.restore();
  });
}

/** As on the page: the marks are over the grid, and under the zero line and the texts. */
function paintDrawing(context: CanvasRenderingContext2D, look: PictureLook): void {
  const { grid, marks, zeroLine, texts } = look.drawing;
  paintPath(context, grid, look.grid);
  marks.forEach((mark) => paintPath(context, mark.path, look.paintOf(mark)));
  paintPath(context, zeroLine, look.zeroLine);
  texts.forEach((text) => paintText(context, text, look.writing));
}

function paintPath(
  context: CanvasRenderingContext2D,
  path: string,
  { fill, stroke, width }: PicturePaint,
): void {
  const shape = new Path2D(path);
  if (fill !== 'none') {
    context.fillStyle = fill;
    context.fill(shape);
  }
  if (stroke !== 'none') {
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.lineJoin = 'round';
    context.stroke(shape);
  }
}

function paintText(
  context: CanvasRenderingContext2D,
  { text, x, y, anchor }: ChartText,
  { font, color }: PictureWriting,
): void {
  context.font = font;
  context.fillStyle = color;
  context.textBaseline = 'middle';
  context.textAlign = anchor === 'middle' ? 'center' : anchor;
  context.direction = isRightToLeft(text) ? 'rtl' : 'ltr';
  context.fillText(text, x, y);
}

/** By its first letter, as `unicode-bidi: plaintext` does on the page. */
function isRightToLeft(text: string): boolean {
  const letter = /\p{L}/u.exec(text);
  return !!letter && RIGHT_TO_LEFT.test(letter[0]);
}
