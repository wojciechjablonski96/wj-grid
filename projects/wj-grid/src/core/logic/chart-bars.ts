import { hasNumberAxis, hasZero, spanOfPlaces, stepsIn, textGap, textsAlong } from './chart-axis';
import { barPath, leastBand, partsOfBand } from './chart-bands';
import { type ChartData, type ChartSeries, type DrawnSeries, drawnSeries } from './chart-data';
import { type ChartScale, chartScale, shareOf, spanWithZero, tickLabels } from './chart-scale';
import {
  type ChartDrawing,
  type ChartFrame,
  type ChartMark,
  type ChartText,
  emptyDrawing,
  fromStart,
  point,
  sharp,
} from './chart-shapes';
import { fitName } from './chart-text';

const MOST_PLACES = 50;
const NAMES_SHARE = 2 / 5;
const LINE_HEIGHT = 1.5;

/** A bar for each number, the first place on top. As high as it needs: its box scrolls (#891, D11). */
export function drawBars(data: ChartData, frame: ChartFrame): ChartDrawing {
  const series = drawnSeries(data);
  const shownPlaces = Math.min(data.placeCount, MOST_PLACES);
  if (series.length === 0 || shownPlaces === 0) {
    return emptyDrawing(frame);
  }
  const names = Array.from({ length: shownPlaces }, (_, place) =>
    fitName(data.placeName(place), frame.width * NAMES_SHARE, frame.measure),
  );
  const axis = numberAxis(series, shownPlaces, names, frame);
  if (axis.length <= 0) {
    return emptyDrawing(frame);
  }
  const least = Math.max(LINE_HEIGHT * frame.fontSize, leastBand(series.length));
  const height = Math.max(frame.height, axis.top + shownPlaces * least);
  const band = (height - axis.top) / shownPlaces;
  const topOf = (place: number) => axis.top + place * band;
  const lineAt = (value: number) =>
    `M${point(sharp(fromStart(frame, axis.at(value))), axis.top)}V${height}`;
  return {
    width: frame.width,
    height,
    shownPlaces,
    grid: axis.scale.ticks.map(lineAt).join(''),
    zeroLine: hasZero(axis.scale) ? lineAt(0) : '',
    bands: names.map((_, place) => ({ x: 0, y: topOf(place), width: frame.width, height: band })),
    marks: marksOf(series, { axis, band, topOf, shownPlaces }, frame),
    texts: [
      ...axis.labels,
      ...names.map((text, place) => nameBeside(text, axis.start, topOf(place) + band / 2, frame)),
    ].filter(({ text }) => text),
  };
}

/** The axis of the numbers, which is on top: under a list that scrolls nobody would see it. */
interface NumberAxis {
  readonly scale: ChartScale;
  readonly labels: readonly ChartText[];
  /** Where it starts, beside the names, and how long it is. */
  readonly start: number;
  readonly length: number;
  /** The room over the bars for its labels. */
  readonly top: number;
  /** Where a number is, counted from the side where one starts to read. */
  at(value: number): number;
}

function numberAxis(
  series: readonly ChartSeries[],
  places: number,
  names: readonly string[],
  frame: ChartFrame,
): NumberAxis {
  const start = Math.max(...names.map((name) => frame.measure(name))) + textGap(frame);
  const span = spanOfPlaces(series, places);
  const scale = chartScale(span && spanWithZero(span), stepsIn(frame.width - start, frame));
  const texts = hasNumberAxis(frame) ? tickLabels(scale, frame.locale) : [];
  // Half of the last label is past the end of the axis.
  const length = frame.width - start - frame.measure(texts.at(-1) ?? '') / 2 - 1;
  const at = (value: number) => start + shareOf(scale, value) * length;
  const labels = texts.map((text, index) => ({ text, at: at(scale.ticks[index]) }));
  return {
    scale,
    start,
    length,
    at,
    top: texts.length > 0 ? 2 * frame.fontSize : 0,
    labels: textsAlong(labels, frame.fontSize, frame),
  };
}

interface BarPlaces {
  readonly axis: NumberAxis;
  readonly band: number;
  readonly shownPlaces: number;
  topOf(place: number): number;
}

function marksOf(
  series: readonly DrawnSeries[],
  { axis, band, topOf, shownPlaces }: BarPlaces,
  frame: ChartFrame,
): readonly ChartMark[] {
  const parts = partsOfBand(band, series.length, frame);
  const base = axis.at(0);
  const pointAt = (start: number, y: number) => point(fromStart(frame, start), y);
  return series.map(({ numbers, color }, at) => {
    const bars = numbers.slice(0, shownPlaces).map((number, place) => {
      const start = topOf(place) + parts.startOf(at);
      const bar = { base, tip: axis.at(number ?? 0), start, thickness: parts.thickness };
      return number ? barPath(bar, pointAt) : '';
    });
    return { path: bars.join(''), paint: 'fill', color };
  });
}

function nameBeside(text: string, start: number, y: number, frame: ChartFrame): ChartText {
  const x = fromStart(frame, start - textGap(frame));
  return { text, x, y, anchor: frame.isRtl ? 'left' : 'right' };
}
