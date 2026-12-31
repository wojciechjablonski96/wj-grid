import {
  type CellFault,
  type CellsOf,
  type CheckResult,
  type CheckedExpression,
  checkExpression,
} from './expression-check';
import type { ExpressionFunctions } from './expression-functions';
import type { ExpressionProblem, ExpressionToken, RowPart } from './expression-tokens';
import { type ParsedExpression, ownColumnsIn, parseExpression } from './expression-tree';

/** A column of the app, as an expression uses it. */
export interface ExpressionColumn<T> extends Pick<CheckedExpression<T>, 'kind' | 'value'> {
  /** Whether the formula of a cell is wrong; without it none is (#887, D13). */
  readonly isWrong?: (row: T) => boolean;
}

/** What an expression gives in each row. */
export interface CalculatedValue<T> extends CheckedExpression<T> {
  /**
   * The first column of its text that is wrong in a row, which has a blank then; `null` for none.
   * Itself `null` when no column can be wrong.
   */
  readonly wrongIn: ((row: T) => string | null) | null;
}

/** What each expression of a set gives, or why it cannot be calculated. */
export type SetResult<T> = CalculatedValue<T> | { readonly problem: ExpressionProblem };

/** An expression, by the id of its column. */
export interface ExpressionEntry {
  readonly id: string;
  readonly tokens: readonly ExpressionToken[];
}

/** The most calculated columns of a grid. */
export const MOST_EXPRESSIONS = 50;

const TOO_MANY: ParsedExpression = { problem: { code: 'too-many', start: 0, end: 0 } };

/**
 * Checks expressions that can use each other, in the order of their use, and gives a result for
 * each id. One that leads back to itself is wrong, and so is one that uses a wrong one.
 */
export function checkExpressions<T>(
  entries: readonly ExpressionEntry[],
  columns: ReadonlyMap<string, ExpressionColumn<T>>,
  functions: ExpressionFunctions,
): ReadonlyMap<string, SetResult<T>> {
  const parsed = new Map(
    entries.map(({ id, tokens }, index) => [
      id,
      index < MOST_EXPRESSIONS ? parseExpression(tokens) : TOO_MANY,
    ]),
  );
  const named = new Map([...parsed].map(([id, expression]) => [id, namedBy(expression)]));
  const uses = new Map([...named].map(([id, names]) => [id, names.filter((it) => parsed.has(it))]));
  const results = new Map<string, SetResult<T>>();

  const columnOf = (id: string, from: string): CheckedExpression<T> | CellFault => {
    const column = columns.get(id);
    if (column) {
      return { ...column, work: 0 };
    }
    if (!parsed.has(id)) {
      return { code: 'column', name: id };
    }
    if (leadsTo(id, from, uses)) {
      return { code: 'circle' };
    }
    const result = resultOf(id);
    return 'problem' in result ? { code: 'wrong-column', id } : result;
  };
  const cellsFor =
    (from: string): CellsOf<T> =>
    (node) => {
      if (node.kind === 'range') {
        return { code: 'other-rows' };
      }
      return node.row ? otherRow(node.row) : columnOf(node.id, from);
    };
  const resultOf = (id: string): SetResult<T> => {
    let result = results.get(id);
    if (!result) {
      // Before the expression itself: from inside it they would add up on the stack.
      for (const used of uses.get(id)!) {
        if (!leadsTo(used, id, uses)) {
          resultOf(used);
        }
      }
      const expression = parsed.get(id)!;
      result =
        'problem' in expression
          ? expression
          : blankWhereWrong(
              checkExpression(expression.tree, functions, cellsFor(id)),
              wrongFinder(named.get(id)!, named, columns),
            );
      results.set(id, result);
    }
    return result;
  };

  return new Map(entries.map(({ id }) => [id, resultOf(id)]));
}

/** A text that follows a column directly is most likely one that lacks its `&`. */
function otherRow({ kind, isFixed, start, end }: RowPart): CellFault {
  return kind === 'key' && !isFixed ? { code: 'unexpected', start, end } : { code: 'other-rows' };
}

function namedBy(expression: ParsedExpression): readonly string[] {
  return 'tree' in expression ? [...ownColumnsIn(expression.tree)] : [];
}

/** A formula that is wrong is no blank to go on with: what reads it is wrong too (#887, D13). */
function blankWhereWrong<T>(
  result: CheckResult<T>,
  wrongIn: CalculatedValue<T>['wrongIn'],
): SetResult<T> {
  if ('problem' in result) {
    return result;
  }
  return wrongIn
    ? { ...result, wrongIn, value: (row) => (wrongIn(row) === null ? result.value(row) : null) }
    : { ...result, wrongIn };
}

/** Finds the first of these columns that is wrong in a row; `null` when none can be. */
function wrongFinder<T>(
  ids: readonly string[],
  named: ReadonlyMap<string, readonly string[]>,
  columns: ReadonlyMap<string, ExpressionColumn<T>>,
): CalculatedValue<T>['wrongIn'] {
  const checked = ids
    .map((id) => ({ id, checks: checksBehind(id, named, columns) }))
    .filter(({ checks }) => checks.length > 0);
  if (checked.length === 0) {
    return null;
  }
  return (row) => checked.find(({ checks }) => checks.some((isWrong) => isWrong(row)))?.id ?? null;
}

/** The checks of the columns of the app that a column is made of; its own when it is one. */
function checksBehind<T>(
  from: string,
  named: ReadonlyMap<string, readonly string[]>,
  columns: ReadonlyMap<string, ExpressionColumn<T>>,
): readonly ((row: T) => boolean)[] {
  return [...reachedFrom(from, named)].flatMap((id) => columns.get(id)?.isWrong ?? []);
}

/** Whether an expression uses another, itself or through others; an id leads to itself. */
function leadsTo(
  from: string,
  target: string,
  uses: ReadonlyMap<string, readonly string[]>,
): boolean {
  return reachedFrom(from, uses).has(target);
}

/** An id, with those it uses, themselves or through others. */
function reachedFrom(
  from: string,
  uses: ReadonlyMap<string, readonly string[]>,
): ReadonlySet<string> {
  const reached = new Set([from]);
  // A set goes on to what is added while it is read.
  for (const id of reached) {
    uses.get(id)?.forEach((used) => reached.add(used));
  }
  return reached;
}
