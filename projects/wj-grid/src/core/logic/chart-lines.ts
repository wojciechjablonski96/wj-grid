import { type UprightPlot, uprightPlot } from './chart-axis';
import { type ChartData, type ChartSeries, type DrawnSeries, drawnSeries } from './chart-data';
import { MARKER_REACH, markerPath } from './chart-markers';
import { spanOfLines } from './chart-scale';
import {
  type ChartDrawing,
  type ChartFrame,
  type ChartMark,
  emptyDrawing,
  fromStart,
  point,
} from './chart-shapes';

export const MARKER_RADIUS = 4;

/** A line through the numbers of each series, with a gap at a blank (#891, D9). */
export function drawLines(data: ChartData, frame: ChartFrame): ChartDrawing {
  const series = drawnSeries(data);
  const plot = uprightPlot(data, frame, {
    leastBand: 1,
    inset: MARKER_RADIUS * MARKER_REACH,
    scaleOver: spanOfLines,
  });
  if (!plot || series.length === 0) {
    return emptyDrawing(frame);
  }
  // One line needs no marker to be told from another.
  const every = series.length > 1 ? Math.ceil(frame.rem / plot.band) : null;
  const marks = series.flatMap((one) => marksOf(one, pointsOf(one, plot, frame), every));
  return { ...plot.axes, marks };
}

interface LinePoint {
  readonly place: number;
  readonly x: number;
  readonly y: number;
}

/** The points of a series, in runs without a blank. */
function pointsOf(
  { numbers }: ChartSeries,
  { axes, startOf, band, yOf }: UprightPlot,
  frame: ChartFrame,
): readonly (readonly LinePoint[])[] {
  const runs: LinePoint[][] = [[]];
  numbers.slice(0, axes.shownPlaces).forEach((number, place) => {
    if (number === null) {
      runs.push([]);
      return;
    }
    const x = fromStart(frame, startOf(place) + band / 2);
    runs[runs.length - 1].push({ place, x, y: yOf(number) });
  });
  return runs;
}

function marksOf(
  { color }: DrawnSeries,
  runs: readonly (readonly LinePoint[])[],
  every: number | null,
): readonly ChartMark[] {
  const line = runs
    .filter((run) => run.length > 1)
    .map((run) => `M${run.map(({ x, y }) => point(x, y)).join('L')}`)
    .join('');
  const markers = runs
    // A number alone has no line, only its marker.
    .flatMap((run) => (run.length === 1 ? run : pointsWithMarker(run, every)))
    .map(({ x, y }) => markerPath(color, x, y, MARKER_RADIUS))
    .join('');
  const marks: readonly ChartMark[] = [
    { path: line, paint: 'line', color },
    { path: markers, paint: 'fill', color },
  ];
  return marks.filter(({ path }) => path);
}

/** Those at every so many places, at the same ones in each line; none for `null`. */
function pointsWithMarker(run: readonly LinePoint[], every: number | null): readonly LinePoint[] {
  return every === null ? [] : run.filter(({ place }) => place % every === 0);
}
