import { type ChartData, MAX_SERIES } from './chart-data';
import { type ChartName, distinctNames } from './chart-names';
import {
  type ChartBox,
  type ChartColor,
  type ChartDrawing,
  type ChartFrame,
  type ChartMark,
  type ChartText,
  emptyDrawing,
  point,
} from './chart-shapes';

/** Why there is no pie: several series, a wrong formula, a negative number, nothing over zero. */
export type NoPieReason = 'series' | 'wrong' | 'negative' | 'nothing';

export interface PiePart {
  /** Empty for the parts that are put together: their name is a text of the grid. */
  readonly name: ChartName;
  /** `null` for the parts that are put together. */
  readonly place: number | null;
  readonly value: number;
  /** Of the whole, from 0 to 1. */
  readonly share: number;
  readonly color: ChartColor;
}

/** The first reason that is true; `null` when a pie can be drawn (#891, D9). */
export function whyNoPie({ series }: ChartData): NoPieReason | null {
  if (series.length > 1) {
    return 'series';
  }
  const numbers = series.at(0)?.numbers ?? [];
  if (series.at(0)?.hasWrong) {
    return 'wrong';
  }
  if (numbers.some((number) => number !== null && number < 0)) {
    return 'negative';
  }
  return numbers.some((number) => number) ? null : 'nothing';
}

/** All the parts up to six; of more, the five largest and the others together. */
export function piePartsOf(data: ChartData): readonly PiePart[] {
  const numbers = data.series.at(0)?.numbers ?? [];
  const all = numbers.flatMap((value, place) => (value === null ? [] : [{ value, place }]));
  const whole = all.reduce((sum, { value }) => sum + value, 0);
  const shown = all.length > MAX_SERIES ? largest(all, MAX_SERIES - 1) : all;
  const names = distinctNames(shown.map(({ place }) => data.placeName(place)));
  const parts = shown.map(({ value, place }, index): PiePart => {
    return { name: names[index], place, value, share: value / whole, color: index };
  });
  if (shown.length === all.length) {
    return parts;
  }
  const kept = new Set(shown);
  const rest = all.reduce((sum, part) => (kept.has(part) ? sum : sum + part.value), 0);
  return [...parts, { name: [], place: null, value: rest, share: rest / whole, color: 'other' }];
}

/** The parts from the top, clockwise, also from right to left, with their percentages. */
export function drawPie(data: ChartData, frame: ChartFrame): ChartDrawing {
  const parts = piePartsOf(data);
  const labels = percentLabels(parts, frame.locale);
  const widest = Math.max(0, ...labels.map((label) => frame.measure(label)));
  const radius = Math.min(
    frame.width / 2 - widest - frame.fontSize,
    frame.height / 2 - 1.5 * frame.fontSize,
  );
  if (radius < frame.rem) {
    return emptyDrawing(frame);
  }
  const pie = { x: frame.width / 2, y: frame.height / 2, radius };
  const slices = slicesOf(parts);
  return {
    ...emptyDrawing(frame),
    marks: slices.map(({ from, to, part }): ChartMark => {
      return { path: slicePath(pie, from, to), paint: 'slice', color: parts[part].color };
    }),
    texts: textsThatFit(
      slices.map(({ from, to, part }) => labelAt(pie, (from + to) / 2, labels[part], frame)),
      frame,
    ),
    // Those without a part of their own are with the others, or blank.
    shownPlaces: data.placeCount,
  };
}

/** The percentage of each part, for its label and for the legend. */
export function percentLabels(parts: readonly PiePart[], locale: string): readonly string[] {
  const format = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  return parts.map(({ share }) => format.format(share));
}

interface PlacedNumber {
  readonly value: number;
  readonly place: number;
}

/** The largest ones, in the order of their places; of equal ones the first. */
function largest(all: readonly PlacedNumber[], count: number): readonly PlacedNumber[] {
  return [...all]
    .sort((a, b) => b.value - a.value || a.place - b.place)
    .slice(0, count)
    .sort((a, b) => a.place - b.place);
}

interface Pie {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** A part that can be seen, from one share of the turn to another. */
interface Slice {
  readonly from: number;
  readonly to: number;
  readonly part: number;
}

function slicesOf(parts: readonly PiePart[]): readonly Slice[] {
  let from = 0;
  return parts.flatMap(({ share }, part) => {
    const slice = { from, to: from + share, part };
    from = slice.to;
    return share > 0 ? [slice] : [];
  });
}

/** Where a share of the turn is, from the top and clockwise. */
function onCircle({ x, y, radius }: Pie, turn: number): readonly [number, number] {
  const angle = 2 * Math.PI * turn;
  return [x + radius * Math.sin(angle), y - radius * Math.cos(angle)];
}

function slicePath(pie: Pie, from: number, to: number): string {
  const largeArc = to - from > 0.5 ? 1 : 0;
  const arcTo = (turn: number, large: number) =>
    `A${pie.radius} ${pie.radius} 0 ${large} 1 ${point(...onCircle(pie, turn))}`;
  // An arc that ends where it starts is nothing, so a whole circle has two.
  return to - from > 0.9999
    ? `M${point(...onCircle(pie, 0))}${arcTo(0.5, 0)}${arcTo(1, 0)}Z`
    : `M${point(pie.x, pie.y)}L${point(...onCircle(pie, from))}${arcTo(to, largeArc)}Z`;
}

function labelAt(pie: Pie, turn: number, text: string, { fontSize }: ChartFrame): ChartText {
  const [x, y] = onCircle({ ...pie, radius: pie.radius + 0.8 * fontSize }, turn);
  const aside = x - pie.x;
  // Over and under the pie a text is in the middle, beside it on its own side.
  if (Math.abs(aside) < fontSize) {
    return { text, x, y, anchor: 'middle' };
  }
  return { text, x, y, anchor: aside > 0 ? 'left' : 'right' };
}

/** Without those that would be written over one before them. */
function textsThatFit(texts: readonly ChartText[], frame: ChartFrame): readonly ChartText[] {
  const taken: ChartBox[] = [];
  return texts.filter((text) => {
    const box = boxOf(text, frame);
    const isFree = !taken.some((other) => touch(box, other));
    if (isFree) {
      taken.push(box);
    }
    return isFree;
  });
}

function boxOf({ text, x, y, anchor }: ChartText, { measure, fontSize }: ChartFrame): ChartBox {
  const width = measure(text);
  const before = { left: 0, middle: width / 2, right: width }[anchor];
  return { x: x - before, y: y - fontSize / 2, width, height: fontSize };
}

function touch(a: ChartBox, b: ChartBox): boolean {
  const isBeside = a.x + a.width <= b.x || b.x + b.width <= a.x;
  return !isBeside && a.y + a.height > b.y && b.y + b.height > a.y;
}
