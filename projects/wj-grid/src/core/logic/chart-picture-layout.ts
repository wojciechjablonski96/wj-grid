import type { ChartLegend, ChartLegendItem } from './chart-legend';
import type { ChartColor, ChartDrawing, ChartText } from './chart-shapes';
import { wrapText } from './chart-text';

/* Where the parts of a chart are in its picture, as the browser lays them out only for the page
   (#891, D18). Lengths are in px. */

const LINE_HEIGHT = 1.5;
const MARGIN_REM = 1;
/** Between the title, the legend and the drawing. */
const GAP_REM = 0.5;
/** Those of the legend on the page. */
const LEAST_COLUMN_REM = 8;
const COLUMN_GAP_REM = 1;
const ROW_GAP_REM = 0.25;
const MARK_REM = 0.75;
const MARK_GAP_REM = 0.5;

export interface PictureWords {
  readonly title: string;
  readonly legend: ChartLegend;
}

export interface PictureFrame {
  readonly rem: number;
  readonly fontSize: number;
  readonly isRtl: boolean;
  /** How wide a text is. */
  measure(text: string): number;
  /** The same for the title, which has a font of its own. */
  measureTitle(text: string): number;
}

export interface PictureText extends ChartText {
  readonly isTitle: boolean;
}

/** A mark of the legend, in a square. */
export interface PictureMark {
  readonly path: string;
  readonly color: ChartColor;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface PictureLayout {
  readonly width: number;
  readonly height: number;
  readonly texts: readonly PictureText[];
  readonly marks: readonly PictureMark[];
  /** The corner of the drawing. */
  readonly drawing: { readonly x: number; readonly y: number };
}

type DrawingSize = Pick<ChartDrawing, 'width' | 'height'>;

/** The title, the legend and then the drawing, one under the other. */
export function layOutPicture(
  { title, legend }: PictureWords,
  drawing: DrawingSize,
  frame: PictureFrame,
): PictureLayout {
  const { rem, measure, measureTitle } = frame;
  const margin = MARGIN_REM * rem;
  const line = LINE_HEIGHT * frame.fontSize;
  const width = drawing.width + 2 * margin;
  const titleLines = wrapText(title, drawing.width, measureTitle);
  const headingLines = wrapText(legend.heading, drawing.width, measure);
  const headingTop = margin + heightOf(titleLines, line, GAP_REM * rem);
  const legendTop = headingTop + heightOf(headingLines, line, GAP_REM * rem);
  const items = layOutItems(legend.items, legendTop, drawing.width, frame);
  const anchor = frame.isRtl ? 'right' : 'left';
  const linesAt = (lines: readonly string[], left: number, top: number): readonly ChartText[] =>
    lines.map((text, index) => {
      const x = frame.isRtl ? width - margin - left : margin + left;
      return { text, x, y: top + (index + 0.5) * line, anchor };
    });
  const written = (texts: readonly ChartText[], isTitle: boolean): readonly PictureText[] =>
    texts.map((text) => ({ ...text, isTitle }));
  const markSize = MARK_REM * rem;
  const drawingTop = items.bottom + GAP_REM * rem;
  return {
    width,
    height: drawingTop + drawing.height + margin,
    texts: [
      ...written(linesAt(titleLines, 0, margin), true),
      ...written(linesAt(headingLines, 0, headingTop), false),
      ...items.placed.flatMap(({ lines, left, top }) =>
        written(linesAt(lines, left + textStart(rem), top), false),
      ),
    ],
    marks: items.placed.map(({ item: { mark, color }, left, top }) => ({
      path: mark,
      color,
      x: frame.isRtl ? width - margin - left - markSize : margin + left,
      y: top + (line - markSize) / 2,
      size: markSize,
    })),
    drawing: { x: margin, y: drawingTop },
  };
}

interface PlacedItem {
  readonly item: ChartLegendItem;
  readonly lines: readonly string[];
  /** Counted from the side where one starts to read. */
  readonly left: number;
  readonly top: number;
}

/** In equal columns, as many as fit; each row is as high as its highest one. */
function layOutItems(
  items: readonly ChartLegendItem[],
  top: number,
  room: number,
  { rem, fontSize, measure }: PictureFrame,
): { readonly placed: readonly PlacedItem[]; readonly bottom: number } {
  const gap = COLUMN_GAP_REM * rem;
  const columns = Math.max(1, Math.floor((room + gap) / (LEAST_COLUMN_REM * rem + gap)));
  const width = (room + gap) / columns - gap;
  const placed: PlacedItem[] = [];
  let bottom = top;
  for (let first = 0; first < items.length; first += columns) {
    const rowTop = first === 0 ? top : bottom + ROW_GAP_REM * rem;
    const row = items.slice(first, first + columns).map((item, column) => {
      const names = wrapText(item.words, width - textStart(rem), measure);
      const lines = item.value ? [...names, item.value] : names;
      return { item, lines, left: column * (width + gap), top: rowTop };
    });
    placed.push(...row);
    const most = Math.max(...row.map(({ lines }) => lines.length));
    bottom = rowTop + most * LINE_HEIGHT * fontSize;
  }
  return { placed, bottom };
}

/** Where the texts of an item start, after its mark. */
function textStart(rem: number): number {
  return (MARK_REM + MARK_GAP_REM) * rem;
}

/** Of a paragraph, with the gap after it; nothing without lines. */
function heightOf(lines: readonly string[], line: number, gap: number): number {
  return lines.length > 0 ? lines.length * line + gap : 0;
}
