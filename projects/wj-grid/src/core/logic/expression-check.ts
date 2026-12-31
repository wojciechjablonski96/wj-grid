import type {
  ExpressionFunction,
  ExpressionFunctions,
  Run,
  Signature,
} from './expression-functions';
import type { ExpressionFault, ExpressionPlace, ExpressionProblem } from './expression-tokens';
import type { ExpressionNode } from './expression-tree';
import { type ExpressionKind, type ExpressionValue, finite } from './expression-values';

/** A part that can be calculated for a row. */
export interface CheckedExpression<T> {
  readonly kind: ExpressionKind;
  readonly value: (row: T) => ExpressionValue;
  /** The work for a row: its parts, with those of the columns it uses. */
  readonly work: number;
}

export type CheckResult<T> = CheckedExpression<T> | { readonly problem: ExpressionProblem };

/** The column of an id, or why there is none. */
export type ColumnOf<T> = (id: string) => CheckedExpression<T> | ExpressionFault;

/** A `""` fits any kind. */
interface CheckedPart<T> extends Omit<CheckedExpression<T>, 'kind'> {
  readonly kind: Signature['gives'];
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
  columnOf: ColumnOf<T>,
): CheckResult<T> {
  const checked = checkPart(tree, functions, columnOf);
  if ('problem' in checked) {
    return checked;
  }
  if (checked.work > MOST_WORK) {
    return wrong(tree, { code: 'too-long' });
  }
  return { ...checked, kind: checked.kind === 'blank' ? 'text' : checked.kind };
}

function checkPart<T>(
  node: ExpressionNode,
  functions: ExpressionFunctions,
  columnOf: ColumnOf<T>,
): CheckedPart<T> | { readonly problem: ExpressionProblem } {
  switch (node.kind) {
    case 'number':
      return constant('number', finite(node.value));
    case 'text':
      return node.value === '' ? constant('blank', null) : constant('text', node.value);
    case 'column': {
      const column = columnOf(node.id);
      return 'code' in column ? wrong(node, column) : { ...column, work: column.work + 1 };
    }
    default:
      return checkCall(node, functions, columnOf);
  }
}

function checkCall<T>(
  node: ExpressionNode & { readonly kind: 'call' },
  functions: ExpressionFunctions,
  columnOf: ColumnOf<T>,
): CheckedPart<T> | { readonly problem: ExpressionProblem } {
  const { name, args } = node;
  const called = functions.byName.get(name);
  if (!called) {
    return wrong(node, { code: 'function', name });
  }
  if (args.length < called.atLeast || args.length > called.atMost) {
    const { atLeast, atMost } = called;
    return wrong(node, { code: 'arguments', name, atLeast, atMost });
  }
  const parts: CheckedPart<T>[] = [];
  for (const arg of args) {
    const part = checkPart(arg, functions, columnOf);
    if ('problem' in part) {
      return part;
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
): Signature | { readonly problem: ExpressionProblem } {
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
): CheckedPart<T> {
  const values = signature.asTexts
    ? parts.map(({ kind, value }) => {
        const write = functions.textOf(kind === 'blank' ? 'text' : kind);
        return (row: T) => write(value(row));
      })
    : parts.map(({ value }) => value);
  return {
    kind: signature.gives,
    value: calling(signature.run, values),
    work: parts.reduce((sum, { work }) => sum + work, 1),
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

function constant<T>(kind: CheckedPart<T>['kind'], value: ExpressionValue): CheckedPart<T> {
  return { kind, value: () => value, work: 1 };
}

function wrong(
  { start, end }: ExpressionPlace,
  fault: ExpressionFault,
): { readonly problem: ExpressionProblem } {
  return { problem: { ...fault, start, end } };
}
