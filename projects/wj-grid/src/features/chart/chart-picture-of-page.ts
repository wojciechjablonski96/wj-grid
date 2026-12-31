import {
  type PicturePaint,
  type PictureWriting,
  paintPicture,
} from '../../core/export/chart-picture';
import type { ChartLegend } from '../../core/logic/chart-legend';
import { type PictureTextKind, layOutPicture } from '../../core/logic/chart-picture-layout';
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
 * D18). `null` when the browser makes none, or refuses to. `chart` has the drawing in it.
 */
export async function pictureOf(chart: HTMLElement, picture: PicturedChart): Promise<Blob | null> {
  try {
    return await painted(chart, picture);
  } catch {
    return null;
  }
}

function painted(
  chart: HTMLElement,
  { title, legend, drawing, frame }: PicturedChart,
): Promise<Blob | null> {
  const page = chart.ownerDocument;
  const styleOf = (selector: string): CSSStyleDeclaration =>
    getComputedStyle(chart.querySelector(selector) ?? chart);
  const paintOf = (selector: string): PicturePaint => {
    const { fill, stroke, strokeWidth } = styleOf(selector);
    return { fill, stroke, width: Number.parseFloat(strokeWidth) };
  };
  const writingOf = (selector: string): PictureWriting => {
    const style = styleOf(selector);
    return { font: fontOf(style), color: style.color };
  };
  const writings: Readonly<Record<PictureTextKind, PictureWriting>> = {
    title: writingOf('.title'),
    heading: writingOf('.heading'),
    name: writingOf('.name'),
    value: writingOf('.value'),
  };
  const measures: Readonly<Record<PictureTextKind, (text: string) => number>> = {
    title: textMeasure(writings.title.font, page),
    heading: textMeasure(writings.heading.font, page),
    name: textMeasure(writings.name.font, page),
    value: textMeasure(writings.value.font, page),
  };
  const measure = (text: string, kind: PictureTextKind): number => measures[kind](text);
  return paintPicture(layOutPicture({ title, legend }, drawing, { ...frame, measure }), {
    document: page,
    drawing,
    background: getComputedStyle(chart.parentElement ?? chart).backgroundColor,
    writing: writingOf('.drawing'),
    grid: paintOf('.grid'),
    zeroLine: paintOf('.zero'),
    // One mark of the paint and of the colour has the look of all.
    paintOf: ({ paint, color }) => paintOf(`.${paint}.color-${color}`),
    writingOf: (kind) => writings[kind],
  });
}
