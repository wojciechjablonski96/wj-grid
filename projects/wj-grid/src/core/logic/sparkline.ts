import type { WjGridSparklineType } from '../model/wj-grid-sparkline';
import { clamp } from './clamp';
import { type NumberSpan, isSeriesNumber, spanOf } from './series-numbers';

/** The width and the height of the drawing, in units of its own: it is stretched to its box. */
export const SPARKLINE_SIZE = 100;

/** The share of its place that a column takes. */
const COLUMN_SHARE = 0.8;
/** The height of the lowest column, so that a zero is not taken for a blank. */
const LEAST_COLUMN = SPARKLINE_SIZE / 20;

/** How to draw a series. */
export interface SparklineShape {
  readonly type: WjGridSparklineType;
  /** The ends of the scale; by default the lowest and the highest number of the series. */
  readonly min?: number;
  readonly max?: number;
}

/** The two paths of a drawing, each empty when there is none. */
export interface SparklinePaths {
  readonly stroke: string;
  readonly fill: string;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** The drawing of a series (#890, D2 to D4). */
export function sparklinePaths(
  values: readonly unknown[] | null | undefined,
  shape: SparklineShape,
): SparklinePaths {
  const series = values ?? [];
  const own = spanOf(series);
  if (!own) {
    return { stroke: '', fill: '' };
  }
  const scale = scaleOf(own, shape);
  if (shape.type === 'columns') {
    return { stroke: '', fill: columnsOf(series, scale) };
  }
  const lines = linesOf(series, scale);
  return {
    stroke: lines.map(lineThrough).join(''),
    fill:
      shape.type === 'area'
        ? lines.map((line) => washUnder(line, heightOf(0, scale))).join('')
        : '',
  };
}

/** The scale: the ends of the app when they leave some space, and zero in it for what has a size. */
function scaleOf(own: NumberSpan, { type, min, max }: SparklineShape): NumberSpan {
  const given = {
    low: isSeriesNumber(min) ? min : own.low,
    high: isSeriesNumber(max) ? max : own.high,
  };
  const { low, high } = given.low < given.high ? given : own;
  if (type === 'line') {
    return { low, high };
  }
  // Only zeros: they lie at the bottom.
  return low === 0 && high === 0
    ? { low, high: 1 }
    : { low: Math.min(low, 0), high: Math.max(high, 0) };
}

/** How far from the top a number is drawn. */
function heightOf(value: number, { low, high }: NumberSpan): number {
  const share = low === high ? 0.5 : clamp((value - low) / (high - low), 0, 1);
  return SPARKLINE_SIZE * (1 - share);
}

/** The points of each run of numbers between two blanks; a number alone is a dash. */
function linesOf(series: readonly unknown[], scale: NumberSpan): readonly (readonly Point[])[] {
  const place = SPARKLINE_SIZE / series.length;
  const runs: Point[][] = [];
  let run: Point[] | null = null;
  series.forEach((value, index) => {
    if (!isSeriesNumber(value)) {
      run = null;
      return;
    }
    if (run === null) {
      run = [];
      runs.push(run);
    }
    run.push({ x: (index + 0.5) * place, y: heightOf(value, scale) });
  });
  return runs.map((points) => (points.length === 1 ? dashAt(points[0], place / 4) : points));
}

function dashAt({ x, y }: Point, reach: number): readonly Point[] {
  return [
    { x: x - reach, y },
    { x: x + reach, y },
  ];
}

function lineThrough(points: readonly Point[]): string {
  return 'M' + points.map(({ x, y }) => `${rounded(x)} ${rounded(y)}`).join('L');
}

/** What is between a line and zero. */
function washUnder(line: readonly Point[], zero: number): string {
  const first = line[0].x;
  const last = line[line.length - 1].x;
  return `${lineThrough([...line, { x: last, y: zero }, { x: first, y: zero }])}Z`;
}

function columnsOf(series: readonly unknown[], scale: NumberSpan): string {
  const place = SPARKLINE_SIZE / series.length;
  const zero = heightOf(0, scale);
  const width = rounded(place * COLUMN_SHARE);
  return series
    .map((value, index) => {
      if (!isSeriesNumber(value)) {
        return '';
      }
      const start = rounded((index + (1 - COLUMN_SHARE) / 2) * place);
      const end = rounded(columnEnd(value, scale, zero));
      return `M${start} ${rounded(zero)}h${width}V${end}h${-width}Z`;
    })
    .join('');
}

/** Where a column ends: over zero, or under it for a negative number. */
function columnEnd(value: number, scale: NumberSpan, zero: number): number {
  const goesUp = value > 0 || (value === 0 && scale.high > 0);
  const end = heightOf(value, scale);
  return goesUp ? Math.min(end, zero - LEAST_COLUMN) : Math.max(end, zero + LEAST_COLUMN);
}

/** Two decimals are finer than a pixel, and keep the path short. */
function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}
