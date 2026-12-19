/**
 * The order of text columns: `Intl.Collator` with `numeric: true` and `sensitivity: 'base'`,
 * made faster for sorting many texts (#271).
 *
 * Each text is split into runs of ASCII digits and runs of other characters. A digit run becomes
 * its number; any other run becomes its rank among all such runs, which the collator finds once
 * per distinct run. Two keys then compare run by run, with plain numbers. Where the runs alone
 * cannot tell (see `decideAt`), the collator compares the two texts, so the order is always the
 * collator's.
 */

/** Runs of ASCII digits, and runs of anything else. */
const RUN = /\d+|\D+/g;

/** A digit the collator reads as a number but a digit run does not hold: such a text is not split. */
const OTHER_DIGIT = /(?![0-9])\p{Nd}/u;

/** The longest digit run a number holds exactly. */
const MAX_EXACT_DIGITS = 15;

/** Sorts after any text that starts with the same characters: finds which runs extend a run. */
const LAST_CHARACTER = '\uFFFF';

/**
 * A text with its runs: a digit run as its value (0 or more), any other run as `-(rank + 1)`.
 * `null` when only the collator can compare the text.
 */
export interface TextKey {
  readonly text: string;
  readonly runs: Float64Array | null;
}

/** The keys of some texts, in their order, and the comparison that orders them. */
export interface TextKeys {
  readonly keys: readonly TextKey[];
  compare(a: TextKey, b: TextKey): number;
}

/** How a locale orders texts: two at a time, or many at once through their keys. */
export interface TextOrder {
  compare(a: string, b: string): number;
  keysOf(texts: readonly string[]): TextKeys;
}

/** The ranks of the runs of other characters, equal runs sharing one. */
interface RunRanks {
  readonly rankOf: ReadonlyMap<string, number>;
  /** Whether the run of rank `low` starts the runs of rank `high` (`low` < `high`). */
  isPrefix(low: number, high: number): boolean;
}

/** The text order of a locale. */
export function textOrder(locale: string): TextOrder {
  const { compare } = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return { compare, keysOf: (texts) => keysOf(texts, compare) };
}

function keysOf(texts: readonly string[], compare: (a: string, b: string) => number): TextKeys {
  const runs = texts.map(splitRuns);
  const ranks = rankRuns(runs, compare);
  const keys = texts.map((text, index) => ({ text, runs: encodeRuns(runs[index], ranks) }));
  return {
    keys,
    compare: (a, b) => {
      const index = a.runs && b.runs ? firstDifference(a.runs, b.runs) : 0;
      if (index < 0) {
        return 0;
      }
      return decideAt(a.runs, b.runs, index, ranks) ?? compare(a.text, b.text);
    },
  };
}

/** The runs of a text, or `null` when it holds a digit that only the collator reads. */
function splitRuns(text: string): string[] | null {
  if (OTHER_DIGIT.test(text)) {
    return null;
  }
  const runs = text.match(RUN) ?? [];
  return runs.some((run) => isDigitRun(run) && run.length > MAX_EXACT_DIGITS) ? null : runs;
}

function isDigitRun(run: string): boolean {
  const code = run.codePointAt(0) ?? 0;
  return code >= 48 && code <= 57;
}

/** Sorts the distinct runs of other characters once, with the collator, and ranks them. */
function rankRuns(
  runLists: readonly (string[] | null)[],
  compare: (a: string, b: string) => number,
): RunRanks {
  const distinct = new Set(
    runLists.flatMap((runs) => runs ?? []).filter((run) => !isDigitRun(run)),
  );
  const sorted = [...distinct].sort(compare);
  const rankOf = new Map<string, number>();
  const firstOfRank: string[] = [];
  for (const run of sorted) {
    const isNewRank = firstOfRank.length === 0 || compare(firstOfRank.at(-1)!, run) !== 0;
    if (isNewRank) {
      firstOfRank.push(run);
    }
    rankOf.set(run, firstOfRank.length - 1);
  }
  const lastExtending = new Int32Array(firstOfRank.length).fill(-1);
  return {
    rankOf,
    isPrefix: (low, high) => {
      if (lastExtending[low] < 0) {
        lastExtending[low] = lastRankExtending(low, firstOfRank, compare);
      }
      return high <= lastExtending[low];
    },
  };
}

/**
 * The highest rank whose runs start with the run of `rank`: those ranks follow it, before the run
 * with `LAST_CHARACTER` added. A binary search, computed only when a comparison needs it.
 */
function lastRankExtending(
  rank: number,
  firstOfRank: readonly string[],
  compare: (a: string, b: string) => number,
): number {
  const bound = firstOfRank[rank] + LAST_CHARACTER;
  let low = rank;
  let high = firstOfRank.length;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (compare(firstOfRank[middle], bound) < 0) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return low;
}

function encodeRuns(runs: string[] | null, ranks: RunRanks): Float64Array | null {
  if (runs === null) {
    return null;
  }
  return Float64Array.from(runs, (run) =>
    isDigitRun(run) ? Number(run) : -(ranks.rankOf.get(run)! + 1),
  );
}

/** The first index where the runs differ, either one's length when one ends first; -1 when equal. */
function firstDifference(left: Float64Array, right: Float64Array): number {
  const shared = Math.min(left.length, right.length);
  for (let index = 0; index < shared; index++) {
    if (left[index] !== right[index]) {
      return index;
    }
  }
  return left.length === right.length ? -1 : shared;
}

/**
 * The order of two texts from their first differing runs, or `null` when only the collator can
 * tell: a number against other characters, a text that ends first, a text not split, or a run that
 * the other run extends while either text goes on (`ab` + `1` against `ab-` + `2`: what follows
 * decides).
 */
function decideAt(
  left: Float64Array | null,
  right: Float64Array | null,
  index: number,
  ranks: RunRanks,
): number | null {
  if (left === null || right === null || index >= left.length || index >= right.length) {
    return null;
  }
  const a = left[index];
  const b = right[index];
  if (a >= 0 && b >= 0) {
    return a - b;
  }
  if (a >= 0 || b >= 0) {
    return null;
  }
  const rankA = -a - 1;
  const rankB = -b - 1;
  const areLastRuns = index === left.length - 1 && index === right.length - 1;
  if (areLastRuns || !ranks.isPrefix(Math.min(rankA, rankB), Math.max(rankA, rankB))) {
    return rankA - rankB;
  }
  return null;
}
