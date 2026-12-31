import { type ChartData, type ChartSeries, drawnSeries } from './chart-data';
import { type ChartScale, chartScale, shareOf, tickLabels } from './chart-scale';
import {
  type ChartBox,
  type ChartDrawing,
  type ChartFrame,
  type ChartText,
  fromStart,
  point,
  sharp,
} from './chart-shapes';
import { fitName } from './chart-text';
import { type NumberSpan, spanOf } from './series-numbers';

/** About one tick every so much. */
const TICK_REM = 3;
const LONGEST_NAME_REM = 8;
/** Narrower than this, the room of the axis of the numbers is needed for the drawing. */
const LEAST_WIDTH_REM = 12;

/** What the kinds with places from side to side have in common: all but their marks. */
export interface UprightPlot {
  readonly axes: Omit<ChartDrawing, 'marks'>;
  /** The width of a place. */
  readonly band: number;
  /** Where a number is, from the top. */
  yOf(value: number): number;
  /** Where a place starts, counted from the side where one starts to read. */
  startOf(place: number): number;
}

export interface UprightKind {
  /** The least width of a place. */
  readonly leastBand: number;
  /** The room at both ends for marks that are wider than their place. */
  readonly inset: number;
  /** What the scale has to hold, for the numbers that are drawn. */
  scaleOver(span: NumberSpan): NumberSpan;
}

/** The axes for columns and lines; `null` when there is no room, or no place. */
export function uprightPlot(
  data: ChartData,
  frame: ChartFrame,
  kind: UprightKind,
): UprightPlot | null {
  const top = frame.fontSize;
  const bottom = frame.height - 2 * frame.fontSize;
  const { shownPlaces, scale, labels, side } = placesThatFit(data, frame, kind, bottom - top);
  const band = roomFor(frame, side, kind) / shownPlaces;
  if (shownPlaces === 0 || band <= 0 || bottom <= top) {
    return null;
  }
  const startOf = (place: number) => side + kind.inset + place * band;
  const yOf = (value: number) => bottom - shareOf(scale, value) * (bottom - top);
  const lineAt = (value: number) =>
    `M${point(fromStart(frame, side), sharp(yOf(value)))}H${fromStart(frame, frame.width)}`;
  const names = Array.from({ length: shownPlaces }, (_, place) => ({
    text: fitName(data.placeName(place), LONGEST_NAME_REM * frame.rem, frame.measure),
    at: startOf(place) + band / 2,
  }));
  const axes = {
    width: frame.width,
    height: frame.height,
    shownPlaces,
    grid: scale.ticks.map(lineAt).join(''),
    zeroLine: hasZero(scale) ? lineAt(0) : '',
    bands: names.map((_, place) => bandBox(frame, startOf(place), band)),
    texts: [
      ...labels.map((text, index) => numberBeside(frame, text, side, yOf(scale.ticks[index]))),
      ...textsAlong(names, bottom + frame.fontSize, frame),
    ],
  };
  return { axes, band, startOf, yOf };
}

/** Whether there is room for the axis of the numbers. */
export function hasNumberAxis({ width, rem }: ChartFrame): boolean {
  return width >= LEAST_WIDTH_REM * rem;
}

/** How many steps of the scale go well with so much room. */
export function stepsIn(length: number, { rem }: ChartFrame): number {
  // The letters of a page may have no size, and then no number of steps is enough.
  return rem > 0 ? Math.floor(length / (TICK_REM * rem)) : 0;
}

export function hasZero({ ticks }: ChartScale): boolean {
  return ticks.includes(0);
}

/** The numbers of the first places. */
export function spanOfPlaces(series: readonly ChartSeries[], places: number): NumberSpan | null {
  return spanOf(series.flatMap(({ numbers }) => numbers.slice(0, places)));
}

/** The gap between two texts, and between a text and what it is of. */
export function textGap({ fontSize }: ChartFrame): number {
  return fontSize / 2;
}

export interface TextAt {
  readonly text: string;
  /** Its middle, counted from the side where one starts to read. */
  readonly at: number;
}

/** Texts in a row, at every second or third place when they are wider than the way between two. */
export function textsAlong(
  texts: readonly TextAt[],
  y: number,
  frame: ChartFrame,
): readonly ChartText[] {
  const widths = texts.map(({ text }) => frame.measure(text));
  const widest = widths.reduce((most, width) => Math.max(most, width), 0) + textGap(frame);
  const between = texts.length > 1 ? texts[1].at - texts[0].at : widest;
  const every = Math.max(1, Math.ceil(widest / between));
  const written: ChartText[] = [];
  let free = 0;
  for (let index = 0; index < texts.length; index += every) {
    const half = widths[index] / 2;
    // The first and the last are moved in when they would stick out of the box.
    const at = Math.max(half, Math.min(frame.width - half, texts[index].at));
    if (texts[index].text && at - half >= free) {
      written.push({ text: texts[index].text, x: fromStart(frame, at), y, anchor: 'middle' });
      free = at + half + textGap(frame);
    }
  }
  return written;
}

interface FittingPlaces {
  readonly shownPlaces: number;
  readonly scale: ChartScale;
  readonly labels: readonly string[];
  /** The room beside the drawing for the labels. */
  readonly side: number;
}

/**
 * The scale is of the places that are shown, these are as many as fit beside its labels, and the
 * labels are as wide as the scale wants. So the room for them grows until it is enough.
 */
function placesThatFit(
  data: ChartData,
  frame: ChartFrame,
  kind: UprightKind,
  height: number,
): FittingPlaces {
  const series = drawnSeries(data);
  const fit = (side: number): FittingPlaces => {
    const room = Math.max(1, Math.floor(roomFor(frame, side, kind) / kind.leastBand));
    const shownPlaces = Math.min(data.placeCount, room);
    const span = spanOfPlaces(series, shownPlaces);
    const scale = chartScale(span && kind.scaleOver(span), stepsIn(height, frame));
    const labels = hasNumberAxis(frame) ? tickLabels(scale, frame.locale) : [];
    return { shownPlaces, scale, labels, side };
  };
  let fitting = fit(0);
  let needed = widthOf(fitting.labels, frame);
  while (needed > fitting.side) {
    fitting = fit(needed);
    needed = widthOf(fitting.labels, frame);
  }
  return fitting;
}

/** The width that the places share. */
function roomFor({ width }: ChartFrame, side: number, { inset }: UprightKind): number {
  return width - side - 2 * inset;
}

function widthOf(labels: readonly string[], frame: ChartFrame): number {
  return labels.length === 0 ? 0 : Math.max(...labels.map(frame.measure)) + textGap(frame);
}

/** A label of the axis of the numbers, next to the drawing. */
function numberBeside(frame: ChartFrame, text: string, side: number, y: number): ChartText {
  const x = fromStart(frame, side - textGap(frame));
  return { text, x, y, anchor: frame.isRtl ? 'left' : 'right' };
}

function bandBox(frame: ChartFrame, start: number, width: number): ChartBox {
  const x = frame.isRtl ? frame.width - start - width : start;
  return { x, y: 0, width, height: frame.height };
}
