import { clamp } from './clamp';
import type { WjGridBounds } from './resolve-column';

/** A resizable column under a group cell, as a group resize began (#448). */
export interface SharedChild {
  readonly id: string;
  /** Its width when the resize began, in rem: its weight in the sharing. */
  readonly width: number;
  readonly bounds: WjGridBounds;
}

/** Resized widths are whole sixteenths of a rem, as `roundNearest` gives them. */
const STEPS_PER_REM = 16;

/** Below this, a float error of a share is not a step of the rounding. */
const EPSILON = 1e-9;

/**
 * The bounds of a group's width: the fixed children's width plus the sum of the resizable
 * children's minimums, and plus the sum of their maximums (#448, D6).
 */
export function groupBounds(children: readonly SharedChild[], fixedWidth: number): WjGridBounds {
  return {
    min: fixedWidth + children.reduce((sum, child) => sum + child.bounds.min, 0),
    max: fixedWidth + children.reduce((sum, child) => sum + child.bounds.max, 0),
  };
}

/**
 * The children's widths that sum to `total`, in rem: shared in proportion to their widths when
 * the resize began, each kept within its bounds, the rest shared again among the others
 * (#448, D3). The total is first kept within the children's bounds and rounded to 1/16 rem;
 * every width is a whole 1/16 rem, the leftover sixteenths going to the largest remainders.
 */
export function distributeWidth(
  children: readonly SharedChild[],
  total: number,
): Readonly<Record<string, number>> {
  const lows = children.map((child) => Math.ceil(child.bounds.min * STEPS_PER_REM - EPSILON));
  const highs = children.map((child) => Math.floor(child.bounds.max * STEPS_PER_REM + EPSILON));
  const target = clamp(Math.round(total * STEPS_PER_REM), sum(lows), sum(highs));
  const shares = share(
    children.map((child) => Math.max(child.width, 0)),
    lows,
    highs,
    target,
  );
  const steps = roundShares(shares, target);
  return Object.fromEntries(
    children.map((child, index) => [child.id, steps[index] / STEPS_PER_REM]),
  );
}

/**
 * Shares `target` by weight within each share's limits: a share that crosses a limit is frozen
 * there before the rest is shared again, the minimums first when they add more than the
 * maximums take away (CSS Flexbox, "Resolving flexible lengths"). Each round freezes at least
 * one share.
 */
function share(
  weights: readonly number[],
  lows: readonly number[],
  highs: readonly number[],
  target: number,
): readonly number[] {
  const shares = [...lows];
  const frozen = weights.map(() => false);
  while (frozen.includes(false)) {
    const open = weights.flatMap((_, index) => (frozen[index] ? [] : [index]));
    const free = target - sum(shares.filter((_, index) => frozen[index]));
    const round = shareRound(weights, open, free);
    for (const index of freezing(round, lows, highs)) {
      shares[index] = clamp(round.get(index)!, lows[index], highs[index]);
      frozen[index] = true;
    }
  }
  return shares;
}

/**
 * The shares a round freezes: all of them when no limit was crossed in total, else the ones
 * whose limit wins (the minimums when they added more than the maximums took away).
 */
function freezing(
  round: ReadonlyMap<number, number>,
  lows: readonly number[],
  highs: readonly number[],
): readonly number[] {
  const open = [...round.keys()];
  const under = sum(open.map((index) => Math.max(lows[index] - round.get(index)!, 0)));
  const over = sum(open.map((index) => Math.max(round.get(index)! - highs[index], 0)));
  if (under === over) {
    return open;
  }
  return under > over
    ? open.filter((index) => round.get(index)! < lows[index])
    : open.filter((index) => round.get(index)! > highs[index]);
}

/** `free` shared among the open indexes by weight, equally when every weight is 0. */
function shareRound(
  weights: readonly number[],
  open: readonly number[],
  free: number,
): ReadonlyMap<number, number> {
  const totalWeight = sum(open.map((index) => weights[index]));
  return new Map(
    open.map((index) => [
      index,
      totalWeight > 0 ? (free * weights[index]) / totalWeight : free / open.length,
    ]),
  );
}

/**
 * The shares as whole steps that sum to `target`: each rounded down, then one more step to the
 * shares with the largest remainders, ties to the earlier one. A share at a limit is whole, so
 * it never gets a step past it.
 */
function roundShares(shares: readonly number[], target: number): readonly number[] {
  const steps = shares.map((value) => Math.floor(value + EPSILON));
  const byRemainder = shares
    .map((value, index) => ({ index, remainder: value - steps[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const left = target - sum(steps);
  for (const { index } of byRemainder.slice(0, left)) {
    steps[index] += 1;
  }
  return steps;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
