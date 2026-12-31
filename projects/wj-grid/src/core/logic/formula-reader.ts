import { type CellsOf, checkFormula } from './expression-check';
import type { ExpressionFunctions } from './expression-functions';
import type { Gathering } from './expression-gathering';
import {
  type CellNode,
  type ExpressionNode,
  type RangeNode,
  parseExpression,
} from './expression-tree';
import type { ExpressionKind, ExpressionValue } from './expression-values';
import type { FormulaProblem } from './formula-problem';
import { formulaTokens } from './formula-text';

/** A cell or a range that a formula names. */
export type FormulaReference = CellNode | RangeNode;

/** What the references of a formula stand for in its cell, by their place in the list. */
export interface FormulaReads {
  valueAt(index: number): ExpressionValue;
  gatheringAt(index: number): Gathering;
}

/** A text that is understood: the same for all the cells that have it. */
export interface ReadFormula {
  /** In the order of the text; also those of a formula that is wrong, when it could be read. */
  readonly references: readonly FormulaReference[];
  /** What is wrong in the text itself, whatever the rows are. */
  readonly problem: FormulaProblem | null;
  /** `null` when something is wrong. */
  readonly valueOf: ((reads: FormulaReads) => ExpressionValue) | null;
}

type ReadTexts = Readonly<Record<ExpressionKind, Map<string, ReadFormula>>>;

/** Reads formulas, and keeps each text as long as some cell has it (#887, D22). */
export class FormulaReader {
  private kept = noTexts();
  /** Those of the revision before, from which the ones that are still there are taken. */
  private before = noTexts();

  constructor(
    /** The kinds of the columns that formulas can name. */
    private readonly kinds: ReadonlyMap<string, ExpressionKind>,
    private readonly functions: ExpressionFunctions,
  ) {}

  /** The texts that no cell had since the last call are let go. */
  startRevision(): void {
    this.before = this.kept;
    this.kept = noTexts();
  }

  /** The formula of a cell, which gives the kind of its column. */
  read(text: string, kind: ExpressionKind): ReadFormula {
    const kept = this.kept[kind];
    let formula = kept.get(text);
    if (!formula) {
      formula = this.before[kind].get(text) ?? this.understand(text, kind);
      kept.set(text, formula);
    }
    return formula;
  }

  private understand(text: string, kind: ExpressionKind): ReadFormula {
    const parsed = parseExpression(formulaTokens(text));
    if ('problem' in parsed) {
      return { references: [], problem: parsed.problem, valueOf: null };
    }
    const references = referencesIn(parsed.tree);
    const checked = checkFormula(parsed.tree, kind, this.functions, this.cellsOf(references));
    return 'problem' in checked
      ? { references, problem: checked.problem, valueOf: null }
      : { references, problem: null, valueOf: checked.value };
  }

  private cellsOf(references: readonly FormulaReference[]): CellsOf<FormulaReads> {
    const indexes = new Map(references.map((reference, index) => [reference, index]));
    return (node) => {
      const kind = this.kinds.get(node.id);
      if (!kind) {
        return { code: 'column', name: node.id };
      }
      const index = indexes.get(node)!;
      return node.kind === 'range'
        ? { kind, gathered: (reads) => reads.gatheringAt(index), work: 0 }
        : { kind, value: (reads) => reads.valueAt(index), work: 0 };
    };
  }
}

function referencesIn(tree: ExpressionNode): readonly FormulaReference[] {
  const references: FormulaReference[] = [];
  const visit = (node: ExpressionNode): void => {
    if (node.kind === 'call') {
      node.args.forEach(visit);
    } else if ('id' in node) {
      references.push(node);
    }
  };
  visit(tree);
  return references;
}

function noTexts(): ReadTexts {
  return { number: new Map(), text: new Map(), date: new Map(), boolean: new Map() };
}
