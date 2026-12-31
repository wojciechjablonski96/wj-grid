import type { FormulaCell } from './formula-cell';

/** A step of the calculation: a formula, or a range that formulas read (#887, D22). */
export abstract class FormulaNode {
  /** What `FormulaOrder` knows of it, kept here since there can be 50,000; 0 is not seen yet. */
  order = 0;
  /** The first in the order that it leads back to. */
  low = 0;
  /** The index of the use to follow next. */
  next = 0;
  isOpen = false;
  usesItself = false;

  abstract readonly useCount: number;

  /** What it reads; `null` when there is nothing to follow. */
  abstract useAt(index: number): FormulaNode | null;

  /** The first wrong cell in it, once it is calculated. */
  abstract firstWrong(): FormulaCell | null;

  /** Before `calculate`, when it is one of a circle, of which it gets all the members. */
  abstract endCircle(members: ReadonlySet<FormulaNode>): void;

  /** After all that it reads. */
  abstract calculate(): void;
}
