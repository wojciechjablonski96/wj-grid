/* What a drawing of a chart is made of, for the page and for a picture alike (#891, D18). */

/** What a drawing is made for. Lengths are in px. */
export interface ChartFrame {
  readonly width: number;
  readonly height: number;
  readonly rem: number;
  readonly fontSize: number;
  readonly isRtl: boolean;
  readonly locale: string;
  /** How wide a text is. */
  measure(text: string): number;
}

/** The place of a series among the colours, from 0, or that of the parts that are put together. */
export type ChartColor = number | 'other';

export interface ChartMark {
  /** The `d` of a path. */
  readonly path: string;
  /** A slice is filled too, with an edge of the background, which parts it from the next. */
  readonly paint: 'fill' | 'line' | 'slice';
  readonly color: ChartColor;
}

export interface ChartText {
  readonly text: string;
  readonly x: number;
  /** The middle of its height. */
  readonly y: number;
  /** The side of the text that is at `x`, whichever way it is written. */
  readonly anchor: 'left' | 'middle' | 'right';
}

export interface ChartBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ChartDrawing {
  readonly width: number;
  /** More than that of the frame when bars need it. */
  readonly height: number;
  /** The path of the lines behind the marks, one at each tick. */
  readonly grid: string;
  /** The path of the line at zero; empty when zero is not in the scale. */
  readonly zeroLine: string;
  readonly marks: readonly ChartMark[];
  readonly texts: readonly ChartText[];
  /** The box of each place that is drawn, to find the one that is pointed at; none for a pie. */
  readonly bands: readonly ChartBox[];
  readonly shownPlaces: number;
}

/** A drawing of nothing: there is no room, or nothing to draw. */
export function emptyDrawing({ width, height }: ChartFrame): ChartDrawing {
  return { width, height, grid: '', zeroLine: '', marks: [], texts: [], bands: [], shownPlaces: 0 };
}

/** A point of a path. Hundredths of a pixel are enough, and keep the path short. */
export function point(x: number, y: number): string {
  return `${toHundredths(x)} ${toHundredths(y)}`;
}

/** In the middle of a pixel, where a line of 1 px is sharp. */
export function sharp(value: number): number {
  return Math.floor(value) + 0.5;
}

/** A place counted from the side where one starts to read. */
export function fromStart({ isRtl, width }: ChartFrame, x: number): number {
  return isRtl ? width - x : x;
}

function toHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}
