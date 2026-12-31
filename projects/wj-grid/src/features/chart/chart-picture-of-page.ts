import { type PicturePaint, paintPicture } from '../../core/export/chart-picture';
import type { ChartLegend } from '../../core/logic/chart-legend';
import { layOutPicture } from '../../core/logic/chart-picture-layout';
import type { ChartDrawing } from '../../core/logic/chart-shapes';
import type { ChartBoxFrame } from './chart-frame';
import { fontOf, textMeasure } from './text-measure';

/** What the picture of a chart shows. */
export interface PicturedChart {
  readonly title: string;
  readonly legend: ChartLegend;
  readonly drawing: ChartDrawing;
  readonly frame: ChartBoxFrame;
}

/**
 * The picture of a chart in the colours and the fonts that it has on the page, of any theme (#891,
 * D18). `null` when the browser makes none. `chart` has the drawing in it.
 */
export function pictureOf(
  chart: HTMLElement,
  { title, legend, drawing, frame }: PicturedChart,
): Promise<Blob | null> {
  const styleOf = (selector: string): CSSStyleDeclaration =>
    getComputedStyle(chart.querySelector(selector) ?? chart);
  const paintOf = (selector: string): PicturePaint => {
    const { fill, stroke, strokeWidth } = styleOf(selector);
    return { fill, stroke, width: Number.parseFloat(strokeWidth) };
  };
  const titleFont = fontOf(styleOf('.title'));
  const measureTitle = textMeasure(titleFont, chart.ownerDocument);
  return paintPicture(layOutPicture({ title, legend }, drawing, { ...frame, measureTitle }), {
    document: chart.ownerDocument,
    drawing,
    background: getComputedStyle(chart.parentElement ?? chart).backgroundColor,
    color: styleOf('.drawing').color,
    font: fontOf(styleOf('.drawing')),
    titleFont,
    grid: paintOf('.grid'),
    zeroLine: paintOf('.zero'),
    // One mark of the paint and of the colour has the look of all.
    paintOf: ({ paint, color }) => paintOf(`.${paint}.color-${color}`),
  });
}
