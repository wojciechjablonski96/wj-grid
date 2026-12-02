import type { WjGridResolvedColumn } from './resolve-column';

/** How one column takes part in sharing the grid's width, in rem. */
export interface ColumnSizing {
  /** Its share of the free space; 0 keeps it at its basis. */
  readonly grow: number;
  /** Its width before the free space is shared. */
  readonly basisRem: number;
  readonly minRem: number;
  /** `Infinity` for none. */
  readonly maxRem: number;
}

/** What {@link sizingOf} reads of a resolved column. */
export type SizedColumn = Pick<
  WjGridResolvedColumn<unknown>,
  'grow' | 'basis' | 'minWidth' | 'maxWidth'
>;

/**
 * How `column` takes part in sharing: its own sizing, or fixed at `fixedWidth` when it is
 * resized or stuck (null when neither).
 */
export function sizingOf(column: SizedColumn, fixedWidth: number | null): ColumnSizing {
  if (fixedWidth !== null) {
    return { grow: 0, basisRem: fixedWidth, minRem: 0, maxRem: Infinity };
  }
  return {
    grow: column.grow,
    basisRem: column.basis,
    minRem: column.minWidth ?? 0,
    maxRem: column.maxWidth ?? Infinity,
  };
}

/** The widths are rounded down to this fraction of a rem: 1/64 rem is a quarter pixel. */
const STEPS_PER_REM = 64;

/** Below this, a float error of the shares is not a step of the rounding. */
const EPSILON = 1e-9;

/**
 * The width of each column in a grid `contentWidthRem` wide, in rem: the CSS flex algorithm,
 * growing only (a basis never shrinks). Each column starts at its basis, kept within its
 * limits; the free space left is shared by `grow`, and a column that would cross its minimum or
 * maximum is frozen there before the rest is shared again. A shared width is rounded down to
 * 1/64 rem, the error carried to the next one, so the total never exceeds the grid and no
 * offset is off by more than 1/64 rem. Before the first measure (`Infinity`) and when the
 * columns do not fit, each column keeps its starting width.
 */
export function columnWidths(
  columns: readonly ColumnSizing[],
  contentWidthRem: number,
): readonly number[] {
  const starting = columns.map((column) => withinLimits(column.basisRem, column));
  const startingTotal = starting.reduce((sum, width) => sum + width, 0);
  if (!Number.isFinite(contentWidthRem) || startingTotal >= contentWidthRem) {
    return starting;
  }
  return roundShares(grow(columns, starting, contentWidthRem));
}

/** `width` kept within the column's limits; the minimum wins over the maximum, as in CSS. */
function withinLimits(width: number, column: ColumnSizing): number {
  return Math.max(column.minRem, Math.min(column.maxRem, width));
}

/** The widths after sharing, and which of them came from a share rather than a limit. */
interface Grown {
  readonly widths: readonly number[];
  readonly shared: readonly boolean[];
}

/**
 * Shares the free space by `grow` and freezes the columns that cross a limit, until none does
 * (CSS Flexbox, "Resolving flexible lengths"). Each round freezes at least one column.
 */
function grow(
  columns: readonly ColumnSizing[],
  starting: readonly number[],
  contentWidthRem: number,
): Grown {
  const widths = [...starting];
  const frozen = columns.map(
    (column, index) => column.grow <= 0 || column.basisRem > starting[index],
  );
  const shared = columns.map(() => false);
  const initialFree = freeSpace(columns, widths, frozen, contentWidthRem);
  while (frozen.includes(false)) {
    const open = columns.flatMap((_, index) => (frozen[index] ? [] : [index]));
    const free = freeSpace(columns, widths, frozen, contentWidthRem);
    const round = shareSpace(columns, open, availableSpace(columns, open, initialFree, free));
    for (const index of freezing(round)) {
      widths[index] = round.widths.get(index)!;
      shared[index] = !round.clamped.has(index);
      frozen[index] = true;
    }
  }
  return { widths, shared };
}

/** One round of sharing: the open columns' widths, which hit a limit, and the total violation. */
interface Round {
  readonly widths: ReadonlyMap<number, number>;
  readonly clamped: ReadonlyMap<number, 'min' | 'max'>;
  /** Positive when the minimums added width, negative when the maximums took it away. */
  readonly violation: number;
}

/**
 * The columns a round freezes: all of them when no limit was crossed in total, else the ones
 * whose limit wins (the minimums when they added width, the maximums when they took it away).
 */
function freezing(round: Round): readonly number[] {
  if (round.violation === 0) {
    return [...round.widths.keys()];
  }
  const limit = round.violation > 0 ? 'min' : 'max';
  return [...round.clamped].flatMap(([index, crossed]) => (crossed === limit ? [index] : []));
}

/** The grid's width less the frozen widths and the bases of the others. */
function freeSpace(
  columns: readonly ColumnSizing[],
  widths: readonly number[],
  frozen: readonly boolean[],
  contentWidthRem: number,
): number {
  const taken = columns.reduce(
    (sum, column, index) => sum + (frozen[index] ? widths[index] : column.basisRem),
    0,
  );
  return contentWidthRem - taken;
}

/**
 * The space shared this round: grow factors that sum to less than 1 share only that part of the
 * initial free space, as in CSS.
 */
function availableSpace(
  columns: readonly ColumnSizing[],
  open: readonly number[],
  initialFree: number,
  free: number,
): number {
  const growSum = open.reduce((sum, index) => sum + columns[index].grow, 0);
  const partial = initialFree * growSum;
  return growSum < 1 && Math.abs(partial) < Math.abs(free) ? partial : free;
}

/** Gives each open column its basis plus its share of `free`, within its limits. */
function shareSpace(
  columns: readonly ColumnSizing[],
  open: readonly number[],
  free: number,
): Round {
  const growSum = open.reduce((sum, index) => sum + columns[index].grow, 0);
  const widths = new Map<number, number>();
  const clamped = new Map<number, 'min' | 'max'>();
  let violation = 0;
  for (const index of open) {
    const column = columns[index];
    const target = column.basisRem + (free * column.grow) / growSum;
    const width = withinLimits(target, column);
    widths.set(index, width);
    violation += width - target;
    if (width !== target) {
      clamped.set(index, width > target ? 'min' : 'max');
    }
  }
  return { widths, clamped, violation: Math.abs(violation) < EPSILON ? 0 : violation };
}

/** Rounds the shared widths down to the step, carrying the error, and keeps the others. */
function roundShares({ widths, shared }: Grown): readonly number[] {
  let carry = 0;
  return widths.map((width, index) => {
    if (!shared[index]) {
      return width;
    }
    const exact = width + carry;
    const rounded = Math.floor(exact * STEPS_PER_REM + EPSILON) / STEPS_PER_REM;
    carry = exact - rounded;
    return rounded;
  });
}

/** Two lists of widths by value, so a resize that changes no width stops at their computed. */
export function sameWidths(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((width, index) => width === b[index]);
}
