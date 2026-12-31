import { Gathering } from './expression-gathering';
import type { FormulaCell } from './formula-cell';
import type { FormulaColumn } from './formula-column';
import { FormulaNode } from './formula-node';

/** The cells between two of a column: one node for all the formulas that name them (#887, D22). */
export class FormulaRange extends FormulaNode {
  /** Whether it is among those that the limit of the sheet has counted. */
  isCounted = false;
  readonly size: number;
  readonly useCount: number;
  private wrong: FormulaCell | null = null;
  private gathered = new Gathering();

  constructor(
    private readonly column: Pick<FormulaColumn<unknown>, 'hasFormulas' | 'formulaAt' | 'valueAt'>,
    private readonly from: number,
    to: number,
  ) {
    super();
    this.size = to - from + 1;
    this.useCount = column.hasFormulas ? this.size : 0;
  }

  get gathering(): Gathering {
    return this.gathered;
  }

  useAt(index: number): FormulaCell | null {
    return this.column.formulaAt(this.from + index);
  }

  firstWrong(): FormulaCell | null {
    return this.wrong;
  }

  /** Its cells are wrong, which is what those that read it need to know. */
  endCircle(): void {
    // Nothing: `calculate` finds them.
  }

  calculate(): void {
    const gathered = new Gathering();
    for (let index = this.from; index < this.from + this.size; index++) {
      const formula = this.column.formulaAt(index);
      if (formula?.problem) {
        this.wrong = formula;
        return;
      }
      gathered.add(formula ? formula.value : this.column.valueAt(index));
    }
    this.gathered = gathered;
  }
}
