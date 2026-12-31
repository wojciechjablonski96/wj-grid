import type { Gathering } from './expression-gathering';
import type { ExpressionValue } from './expression-values';
import { FormulaNode } from './formula-node';
import type { FormulaProblem } from './formula-problem';
import type { FormulaRange } from './formula-range';
import type { FormulaReads, ReadFormula } from './formula-reader';

/** What a formula gives in its cell. */
export interface FormulaResult {
  /** A blank when something is wrong. */
  readonly value: ExpressionValue;
  readonly problem: FormulaProblem | null;
}

/** What a reference stands for; `null` is also what a wrong one has. */
export type FormulaTarget = ExpressionValue | FormulaCell | FormulaRange;

/** A cell with a formula, in a revision of the sheet (#887, D22). */
export class FormulaCell extends FormulaNode implements FormulaReads, FormulaResult {
  value: ExpressionValue = null;
  problem: FormulaProblem | null = null;
  private targets: readonly FormulaTarget[] = [];

  constructor(
    readonly formula: ReadFormula,
    readonly columnId: string,
    /** `null` in a row that is not in the sheet. */
    readonly address: number | null,
  ) {
    super();
  }

  /** Gives it what each reference stands for, and what is wrong with the formula itself. */
  link(targets: readonly FormulaTarget[], problem: FormulaProblem | null): void {
    this.targets = targets;
    this.problem = problem;
  }

  get useCount(): number {
    return this.targets.length;
  }

  useAt(index: number): FormulaNode | null {
    const target = this.targets[index];
    return target instanceof FormulaNode ? target : null;
  }

  valueAt(index: number): ExpressionValue {
    const target = this.targets[index];
    return target instanceof FormulaCell ? target.value : (target as ExpressionValue);
  }

  gatheringAt(index: number): Gathering {
    return (this.targets[index] as FormulaRange).gathering;
  }

  firstWrong(): FormulaCell | null {
    return this.problem ? this : null;
  }

  endCircle(members: ReadonlySet<FormulaNode>): void {
    const index = this.targets.findIndex(
      (target) => target instanceof FormulaNode && members.has(target),
    );
    this.problem ??= { code: 'circle', ...this.placeOf(index) };
  }

  calculate(): void {
    this.problem ??= this.wrongRead();
    if (!this.problem) {
      this.value = this.formula.valueOf?.(this) ?? null;
    }
  }

  /** The first wrong cell in the order of the text. */
  private wrongRead(): FormulaProblem | null {
    for (let index = 0; index < this.targets.length; index++) {
      const wrong = this.useAt(index)?.firstWrong();
      if (wrong) {
        const { columnId: id, address } = wrong;
        return { code: 'wrong-cell', id, address, ...this.placeOf(index) };
      }
    }
    return null;
  }

  private placeOf(index: number): { readonly start: number; readonly end: number } {
    const { start, end } = this.formula.references[index];
    return { start, end };
  }
}
