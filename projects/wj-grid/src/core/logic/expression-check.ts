import type {
  ExpressionFunction,
  ExpressionFunctions,
  Run,
  Signature,
} from './expression-functions';
import { Gathering } from './expression-gathering';
import type { ExpressionFault, ExpressionPlace, ExpressionProblem } from './expression-tokens';
import type { CellNode, ExpressionNode, RangeNode } from './expression-tree';
import { type ExpressionKind, type ExpressionValue, finite } from './expression-values';

/** A part that can be calculated for a row. */
export interface CheckedExpression<T> {
  readonly kind: ExpressionKind;
  readonly value: (row: T) => ExpressionValue;
  /** The work for a row: its parts, with those of the columns it uses. */
  readonly work: number;
}

export type CheckResult<T> = CheckedExpression<T> | { readonly problem: ExpressionProblem };

/** What is between two cells. */
export interface CheckedRange<T> {
  readonly kind: ExpressionKind;
  readonly gathered: (row: T) => Gathering;
  readonly work: number;
}

/** Why there is no such cell; with a place when only a part of it is wrong. */
export type CellFault = ExpressionFault & Partial<ExpressionPlace>;

/** Finds what an expression names: a cell, or a range where it has one. */
export type CellsOf<T> = (
  node: CellNode | RangeNode,
) => CheckedExpression<T> | CheckedRange<T> | CellFault;

/** A `""` fits any kind. */
interface CheckedValue<T> extends Omit<CheckedExpression<T>, 'kind'> {
  readonly kind: Signature['gives'];
}

type CheckedPart<T> = CheckedValue<T> | CheckedRange<T>;

interface Wrong {
  readonly problem: ExpressionProblem;
}

/** The most work for a row: columns that use each other twice would double it each time. */
const MOST_WORK = 1000;

/**
 * Checks the kinds of an expression, and makes the function that calculates it. Nothing is made
 * from text, so the strictest Content Security Policy allows it.
 */
export function checkExpression<T>(
  tree: ExpressionNode,
  functions: ExpressionFunctions,
  cellsOf: CellsOf<T>,
): CheckResult<T> {
  const checked = checkWhole(tree, functions, cellsOf);
  if ('problem' in checked) {
    return checked;
  }
  return { ...checked, kind: checked.kind === 'blank' ? 'text' : checked.kind };
}

/** The same for a formula, which gives the kind of its cell or a blank (#887, D3). */
export function checkFormula<T>(
  tree: ExpressionNode,
  kind: ExpressionKind,
  functions: ExpressionFunctions,
  cellsOf: CellsOf<T>,
): CheckResult<T> {
  const checked = checkWhole(tree, functions, cellsOf);
  if ('problem' in checked) {
    return checked;
  }
  return checked.kind === kind || checked.kind === 'blank'
    ? { ...checked, kind }
    : wrong(tree, { code: 'kind', expected: [kind], found: checked.kind });
}

function checkWhole<T>(
  tree: ExpressionNode,
  functions: ExpressionFunctions,
  cellsOf: CellsOf<T>,
): CheckedValue<T> | Wrong {
  const checked = checkPart(tree, functions, cellsOf);
  if ('gathered' in checked) {
    return wrong(tree, { code: 'range-use' });
  }
  if ('work' in checked && checked.work > MOST_WORK) {
    return wrong(tree, { code: 'too-long' });
  }
  return checked;
}

function checkPart<T>(
  node: ExpressionNode,
  functions: ExpressionFunctions,
  cellsOf: CellsOf<T>,
): CheckedPart<T> | Wrong {
  switch (node.kind) {
    case 'number':
      return constant('number', finite(node.value));
    case 'text':
      return node.value === '' ? constant('blank', null) : constant('text', node.value);
    case 'column':
    case 'range': {
      const cells = cellsOf(node);
      return 'code' in cells ? wrong(node, cells) : { ...cells, work: cells.work + 1 };
    }
    default:
      return checkCall(node, functions, cellsOf);
  }
}

function checkCall<T>(
  node: ExpressionNode & { readonly kind: 'call' },
  functions: ExpressionFunctions,
  cellsOf: CellsOf<T>,
): CheckedValue<T> | Wrong {
  const { name, args } = node;
  const called = functions.byName.get(name);
  if (!called) {
    return wrong(node, { code: 'function', name });
  }
  const hasRange = args.some(({ kind }) => kind === 'range');
  if ((args.length < called.atLeast && !hasRange) || args.length > called.atMost) {
    const { atLeast, atMost } = called;
    return wrong(node, { code: 'arguments', name, atLeast, atMost });
  }
  const parts: CheckedPart<T>[] = [];
  for (const arg of args) {
    const part = checkPart(arg, functions, cellsOf);
    if ('problem' in part) {
      return part;
    }
    if ('gathered' in part && !called.signatures[0].gather) {
      return wrong(arg, { code: 'range-use' });
    }
    parts.push(part);
  }
  const signature = signatureFor(called, parts, args);
  return 'problem' in signature ? signature : applied(signature, parts, functions);
}

/** The first signature that the kinds fit, or the first argument that fits none. */
function signatureFor<T>(
  called: ExpressionFunction,
  parts: readonly CheckedPart<T>[],
  args: readonly ExpressionNode[],
): Signature | Wrong {
  let fitting = called.signatures;
  for (const [index, { kind }] of parts.entries()) {
    const before = fitting;
    fitting = fitting.filter((signature) => {
      const taken = takenAt(signature, index);
      return kind === 'blank' || taken === 'any' || taken === kind;
    });
    if (fitting.length === 0) {
      const expected = [...new Set(before.map((signature) => takenAt(signature, index)))];
      return wrong(args[index], {
        code: 'kind',
        expected: expected as readonly ExpressionKind[],
        found: kind as ExpressionKind,
      });
    }
  }
  return fitting[0];
}

function takenAt({ takes }: Signature, index: number): Signature['takes'][number] {
  return takes[Math.min(index, takes.length - 1)];
}

function applied<T>(
  signature: Signature,
  parts: readonly CheckedPart<T>[],
  functions: ExpressionFunctions,
): CheckedValue<T> {
  const values = parts.filter((part) => 'value' in part);
  const { gives: kind, gather, run } = signature;
  return {
    kind,
    value:
      gather && values.length < parts.length
        ? gathering(gather, parts)
        : calling(run, signature.asTexts ? textsOf(values, functions) : values.map(valueOf)),
    work: parts.reduce((sum, { work }) => sum + work, 1),
  };
}

function valueOf<T>({ value }: CheckedValue<T>): CheckedValue<T>['value'] {
  return value;
}

function textsOf<T>(
  values: readonly CheckedValue<T>[],
  functions: ExpressionFunctions,
): readonly ((row: T) => string)[] {
  return values.map(({ kind, value }) => {
    const write = functions.textOf(kind === 'blank' ? 'text' : kind);
    return (row) => write(value(row));
  });
}

/** For a function with a range among its arguments. */
function gathering<T>(
  gather: NonNullable<Signature['gather']>,
  parts: readonly CheckedPart<T>[],
): (row: T) => ExpressionValue {
  return (row) => {
    const all = new Gathering();
    for (const part of parts) {
      if ('gathered' in part) {
        all.addAll(part.gathered(row));
      } else {
        all.add(part.value(row));
      }
    }
    return gather(all);
  };
}

/** A function for a row; those of one and two values, which are most, make no list for them. */
function calling<T>(
  run: Run,
  values: readonly ((row: T) => ExpressionValue)[],
): (row: T) => ExpressionValue {
  const [first, second] = values;
  switch (values.length) {
    case 1:
      return (row) => run(first(row));
    case 2:
      return (row) => run(first(row), second(row));
    default:
      return (row) => run(...values.map((value) => value(row)));
  }
}

function constant<T>(kind: CheckedValue<T>['kind'], value: ExpressionValue): CheckedValue<T> {
  return { kind, value: () => value, work: 1 };
}

function wrong({ start, end }: ExpressionPlace, fault: CellFault): Wrong {
  return { problem: { start, end, ...fault } };
}
