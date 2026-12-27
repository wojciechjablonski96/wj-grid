import { sumOf } from './aggregates';
import { isBlank } from './blank';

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

/** The totals of the values of cells, whatever their columns; `null` for less than two cells. */
export function markedTotals(values: readonly unknown[]): MarkedTotals | null {
  if (values.length < 2) {
    return null;
  }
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

function isUsableNumber(value: unknown): value is number | bigint {
  return typeof value === 'bigint' || Number.isFinite(value);
}
