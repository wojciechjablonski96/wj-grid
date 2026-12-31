import type { NumberSpan } from './series-numbers';

/** The axis of the numbers: its ends are the first tick and the last (#891, D10). */
export interface ChartScale {
  readonly ticks: readonly number[];
  /** How many digits it takes to write each tick exactly. */
  readonly digits: number;
  /** Too large or too small for a short form: "1E18". */
  readonly hasExponent: boolean;
}

/** From here on a short form has no word, and writes all the zeros. */
const LARGEST_SHORT = 1e15;
/** A step of a smaller power of ten is all zeros too. */
const SMALLEST_POWER = -6;
/** A step this much smaller than the numbers would be lost in how a computer keeps them. */
const SMALLEST_SHARE = 1e-12;

/** A scale with round ends around these numbers, in about so many steps; 0 to 1 without any. */
export function chartScale(span: NumberSpan | null, steps: number): ChartScale {
  const { low, high } = withLength(span);
  const farthest = Math.max(Math.abs(low), Math.abs(high));
  const count = Math.max(1, steps);
  // Divided first: the length of a span on both sides of zero may be infinite.
  const step = roundStep(Math.max(high / count - low / count, farthest * SMALLEST_SHARE));
  const size = numberOf(1, step);
  const first = Math.floor(wholeWhenNear(low / size));
  const last = Math.max(first + 1, Math.ceil(wholeWhenNear(high / size)));
  const indexes = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  return {
    ticks: indexes.map((index) => numberOf(index, step)),
    digits: Math.max(...indexes.map((index) => digitsOf(index * step.digit))),
    hasExponent: farthest >= LARGEST_SHORT || step.power < SMALLEST_POWER,
  };
}

/** Where a number is between the ends: 0 at the first, 1 at the last. */
export function shareOf({ ticks }: ChartScale, value: number): number {
  const [low] = ticks;
  const high = ticks[ticks.length - 1];
  return (value - low) / (high - low);
}

/** The span of what is drawn from zero, as a column is. */
export function spanWithZero({ low, high }: NumberSpan): NumberSpan {
  return { low: Math.min(0, low), high: Math.max(0, high) };
}

/** Lines show the change: zero is in only when the numbers come near it (#891, D9). */
export function spanOfLines(span: NumberSpan): NumberSpan {
  const distances = [Math.abs(span.low), Math.abs(span.high)];
  const isNearZero = Math.min(...distances) < Math.max(...distances) / 2;
  return isNearZero ? spanWithZero(span) : span;
}

/** The ticks as short as they can be and still exact, so no two are the same. */
export function tickLabels({ ticks, digits, hasExponent }: ChartScale, locale: string): string[] {
  const options = { maximumSignificantDigits: digits };
  const short = new Intl.NumberFormat(locale, { ...options, notation: 'compact' });
  const long = new Intl.NumberFormat(locale, { ...options, notation: 'scientific' });
  return ticks.map((tick) => (hasExponent && tick !== 0 ? long : short).format(tick));
}

/** A digit times a power of ten: 2 and 3 for 2,000. */
interface Step {
  readonly digit: number;
  readonly power: number;
}

function withLength(span: NumberSpan | null): NumberSpan {
  if (!span || (span.low === 0 && span.high === 0)) {
    return { low: 0, high: 1 };
  }
  return span.low === span.high ? spanWithZero(span) : span;
}

/** The next of 1, 2 or 5 times a power of ten. */
function roundStep(least: number): Step {
  const power = Math.floor(Math.log10(least));
  const digit = wholeWhenNear(least / 10 ** power);
  const next = [1, 2, 5].find((round) => digit <= round);
  return next ? { digit: next, power } : { digit: 1, power: power + 1 };
}

/** Read from a text, as a computer has no exact 0.1 to multiply by. */
function numberOf(index: number, { digit, power }: Step): number {
  return Number(`${index * digit}e${power}`);
}

/** 3 for 2.9999999999999996, which would give a step too many. */
function wholeWhenNear(value: number): number {
  const whole = Math.round(value);
  return Math.abs(value - whole) < 1e-9 ? whole : value;
}

/** The digits of a whole number without the zeros at its end. */
function digitsOf(whole: number): number {
  let digits = Math.abs(whole);
  while (digits > 0 && digits % 10 === 0) {
    digits /= 10;
  }
  return `${digits}`.length;
}
