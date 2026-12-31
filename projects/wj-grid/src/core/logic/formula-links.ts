import type { RowPart } from './expression-tokens';
import type { ExpressionValue } from './expression-values';
import type { FormulaCell, FormulaTarget } from './formula-cell';
import type { FormulaColumn } from './formula-column';
import type { FormulaFault, FormulaProblem } from './formula-problem';
import { FormulaRange } from './formula-range';
import type { FormulaReference } from './formula-reader';
import type { SheetRows } from './sheet-rows';

/** The row of a formula, whose cells it names without a row. */
export interface OwnRow<T> {
  /** `null` when it is not in the sheet. */
  readonly index: number | null;
  cellOf(column: FormulaColumn<T>): FormulaCell | ExpressionValue;
}

/** The most cells in the ranges of one formula. */
const MOST_CELLS = 100_000;
/** The most in the different ranges of a sheet. */
const MOST_SHEET_CELLS = 5_000_000;

/** Finds what the references of formulas stand for, within the limits on ranges (#887, D22). */
export class FormulaLinks<T> {
  private counted = 0;

  constructor(
    private readonly rows: SheetRows<T>,
    private readonly columnOf: (id: string) => FormulaColumn<T> | null,
  ) {}

  /**
   * The order of the calls is that in which the limit of the sheet counts. A row outside is not
   * counted for the others: which of those is asked for first must not matter.
   */
  link(cell: FormulaCell, own: OwnRow<T>): void {
    const { references } = cell.formula;
    let { problem } = cell.formula;
    const targets = references.map((reference): FormulaTarget => {
      const target = this.targetOf(reference, own);
      if (target === undefined) {
        problem = earlier(problem, problemAt(reference, this.whyMissing(reference)));
      }
      return target ?? null;
    });
    const past = this.pastLimit(targets);
    if (past !== null) {
      const tooMany = problemAt(references[past], { code: 'too-many-cells' });
      cell.link(targets.map(withoutRange), earlier(problem, tooMany));
      return;
    }
    cell.link(targets, problem);
    if (own.index !== null) {
      this.count(targets);
    }
  }

  /** `undefined` when there is no such row. */
  private targetOf(reference: FormulaReference, own: OwnRow<T>): FormulaTarget | undefined {
    const column = this.columnOf(reference.id);
    if (!column) {
      return null;
    }
    if (reference.kind === 'column') {
      const index = this.indexOf(reference.row);
      return reference.row
        ? index === null
          ? undefined
          : column.targetAt(index)
        : own.cellOf(column);
    }
    const from = reference.from ? this.indexOf(reference.from) : own.index;
    const to = reference.to ? this.indexOf(reference.to) : own.index;
    return from === null || to === null ? undefined : column.rangeBetween(from, to);
  }

  /** An address in a stored text is one that no row had when it was written. */
  private indexOf(row?: RowPart): number | null {
    const address = row?.kind === 'key' ? this.rows.addressOf(row.name) : null;
    return address === null ? null : address - 1;
  }

  private whyMissing(reference: FormulaReference): FormulaFault {
    const parts = reference.kind === 'range' ? [reference.from, reference.to] : [reference.row];
    const missing = parts.find((part) => part && this.indexOf(part) === null);
    if (!missing) {
      return { code: 'no-address' };
    }
    if (!this.rows.hasKeys) {
      return { code: 'no-row-ids' };
    }
    return { code: missing.kind === 'key' ? 'key' : 'row', name: missing.name };
  }

  /** The index of the range with which a formula reads too many cells. */
  private pastLimit(targets: readonly FormulaTarget[]): number | null {
    const added = new Set<FormulaRange>();
    let size = 0;
    let counted = this.counted;
    for (const [index, target] of targets.entries()) {
      if (target instanceof FormulaRange) {
        size += target.size;
        if (!target.isCounted && !added.has(target)) {
          added.add(target);
          counted += target.size;
        }
        if (size > MOST_CELLS || counted > MOST_SHEET_CELLS) {
          return index;
        }
      }
    }
    return null;
  }

  private count(targets: readonly FormulaTarget[]): void {
    for (const target of targets) {
      if (target instanceof FormulaRange && !target.isCounted) {
        target.isCounted = true;
        this.counted += target.size;
      }
    }
  }
}

/** The single cells are few, and a circle can go through them. */
function withoutRange(target: FormulaTarget): FormulaTarget {
  return target instanceof FormulaRange ? null : target;
}

function problemAt({ start, end }: FormulaReference, fault: FormulaFault): FormulaProblem {
  return { ...fault, start, end };
}

/** Of two problems the one that comes first in the text. */
function earlier(problem: FormulaProblem | null, other: FormulaProblem): FormulaProblem {
  return problem && problem.start <= other.start ? problem : other;
}
