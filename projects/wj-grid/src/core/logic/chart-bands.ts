import type { ChartFrame } from './chart-shapes';

/* How the series of a place share its band, in columns and in bars (#891, D11). */

const LEAST_THICKNESS = 3;
const BETWEEN_SERIES = 2;
const LEAST_BETWEEN_PLACES = 4;
const BETWEEN_PLACES_SHARE = 1 / 4;
const MOST_THICKNESS_REM = 2.5;
const ROUNDING = 3;

/** The least room of a place with so many series. */
export function leastBand(seriesCount: number): number {
  return seriesCount * LEAST_THICKNESS + (seriesCount - 1) * BETWEEN_SERIES + LEAST_BETWEEN_PLACES;
}

export interface BandParts {
  readonly thickness: number;
  /** Where the bar of a series starts in its band. */
  startOf(series: number): number;
}

/** The bars of a band, next to each other and in its middle. */
export function partsOfBand(band: number, seriesCount: number, { rem }: ChartFrame): BandParts {
  const gaps = (seriesCount - 1) * BETWEEN_SERIES;
  const room = (band * (1 - BETWEEN_PLACES_SHARE) - gaps) / seriesCount;
  const thickness = Math.min(MOST_THICKNESS_REM * rem, Math.max(LEAST_THICKNESS, room));
  const first = (band - gaps - thickness * seriesCount) / 2;
  return { thickness, startOf: (series) => first + series * (thickness + BETWEEN_SERIES) };
}

export interface Bar {
  /** Where it starts, at zero, and where it ends, at its number. */
  readonly base: number;
  readonly tip: number;
  /** Its edge along the axis of the places. */
  readonly start: number;
  readonly thickness: number;
}

/**
 * A bar with rounded corners at its number. `pointAt` says where a point is, from its place along
 * the axis of the numbers and that along the places: a column and a bar differ in nothing else.
 */
export function barPath(
  { base, tip, start, thickness }: Bar,
  pointAt: (along: number, across: number) => string,
): string {
  const radius = Math.min(ROUNDING, thickness / 2, Math.abs(tip - base));
  const shoulder = tip - Math.sign(tip - base) * radius;
  const end = start + thickness;
  return [
    `M${pointAt(base, start)}`,
    `L${pointAt(shoulder, start)}`,
    `Q${pointAt(tip, start)} ${pointAt(tip, start + radius)}`,
    `L${pointAt(tip, end - radius)}`,
    `Q${pointAt(tip, end)} ${pointAt(shoulder, end)}`,
    `L${pointAt(base, end)}Z`,
  ].join('');
}
