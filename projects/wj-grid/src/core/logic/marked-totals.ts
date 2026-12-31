import { sumOf } from './aggregates';
import { isBlank } from './blank';

/** A marked cell, as its column reads it. */
export interface MarkedCell {
  readonly value: unknown;
  /** The value is missing because of a formula that is wrong (#887). */
  readonly isWrong: boolean;
}

/** What the marked cells add up to (#292). */
export interface MarkedTotals {
  /** The cells that are not blank. */
  readonly count: number;
  /** Of the numbers; `null` without any. */
  readonly numbers: NumberTotals | null;
}

export interface NumberTotals {
  readonly sum: number | bigint;
  readonly average: number;
  readonly min: number | bigint;
  readonly max: number | bigint;
}

/**
 * The totals of cells, whatever their columns; `null` for less than two cells, and with a wrong one,
 * as they would look right and not be (#887, D13).
 */
export function markedTotals(cells: readonly MarkedCell[]): MarkedTotals | null {
  if (cells.length < 2 || cells.some(({ isWrong }) => isWrong)) {
    return null;
  }
  const values = cells.map(({ value }) => value);
  return {
    count: values.filter((value) => !isBlank(value)).length,
    numbers: numberTotals(values.filter(isUsableNumber)),
  };
}

function numberTotals(numbers: readonly (number | bigint)[]): NumberTotals | null {
  if (numbers.length === 0) {
    return null;
  }
  const sum = sumOf(numbers);
  return {
    sum,
    average: Number(sum) / numbers.length,
    // Not `Math.min`, which takes no big integer, nor as many arguments.
    min: numbers.reduce((least, value) => (value < least ? value : least)),
    max: numbers.reduce((most, value) => (value > most ? value : most)),
  };
}

/** Whether a value counts as a number: not when it is infinite or no number. */
export function isUsableNumber(value: unknown): value is number | bigint {
  return typeof value === 'bigint' || Number.isFinite(value);
}
