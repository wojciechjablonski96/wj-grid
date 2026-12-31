import type { CheckResult } from '../../core/logic/expression-check';
import {
  nameKey,
  shownTokens,
  storedExpression,
  storedTokens,
} from '../../core/logic/expression-notation';
import { resolveColumn } from '../../core/logic/resolve-column';
import type { WjGridAggregateName } from '../../core/model/wj-grid-aggregate';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import { calculatedColumn } from './calculated-columns';
import { type Calculation, checkAll } from './calculation';
import { problemText } from '../../core/logic/problem-text';

/** What is in the fields of the dialog: an entry whose expression is as people read it. */
export type CalculatedDraft = WjGridCalculatedColumn;

/** What is wrong in the expression, and where in the text of the field. */
export interface DraftProblem {
  readonly message: string;
  readonly start: number;
  readonly end: number;
}

/** A right expression. */
export interface RightDraft {
  readonly kind: WjGridColumnType;
  /** The entry for the list, with the text to store. */
  readonly entry: WjGridCalculatedColumn;
  readonly result: CheckResult<unknown>;
}

const NUMBER_TOTALS = ['sum', 'average', 'min', 'max', 'count'] as const;
const DATE_TOTALS = ['min', 'max', 'count'] as const;
const OTHER_TOTALS = ['count'] as const;

/** Checks what is written, among the other expressions of the list (#886, D13). */
export function checkDraft(
  draft: CalculatedDraft,
  calculation: Calculation,
): RightDraft | { readonly problem: DraftProblem } {
  const { list, notation, options } = calculation;
  const tokens = shownTokens(draft.expression, notation);
  const others = list.map(({ id, expression }) =>
    id === draft.id ? { id, tokens } : { id, tokens: storedTokens(expression) },
  );
  const isNew = !list.some(({ id }) => id === draft.id);
  const entries = isNew ? [...others, { id: draft.id, tokens }] : others;
  const result = checkAll(calculation, entries).get(draft.id)!;
  if ('problem' in result) {
    const { problem } = result;
    const read = {
      text: draft.expression,
      columns: notation.columns,
      shown: (piece: string) => piece,
    };
    const message = problemText(problem, read, options.texts);
    return { problem: { message, start: problem.start, end: problem.end } };
  }
  const entry = { ...draft, expression: storedExpression(tokens) };
  return { kind: result.kind, entry, result };
}

/** What the column would show in a row, in words (#886, D13). */
export function rowLine(
  { entry, result }: RightDraft,
  row: unknown,
  calculation: Calculation,
): string {
  const { texts } = calculation.options;
  const { intl } = calculation.port;
  const column = calculatedColumn(entry, result, calculation);
  const { value, text } = resolveColumn(column, intl.locale(), intl.texts());
  const shown = value(row) === null ? '' : text(row).trim();
  return shown === '' ? texts.firstRowBlank : texts.firstRow(shown);
}

/** Why a column cannot have this name; empty when it can (#886, D12). */
export function nameProblem(
  { id, header }: CalculatedDraft,
  { port, options: { texts } }: Calculation,
): string {
  const name = header.trim();
  if (name === '') {
    return texts.nameMissing;
  }
  const list = port.list();
  // Only for a new name: one that the app gave to a column of its own must not stop a change.
  if (list.find((entry) => entry.id === id)?.header.trim() === name) {
    return '';
  }
  const others = [...port.appColumns(), ...list.filter((entry) => entry.id !== id)];
  const isTaken = others.some((column) => nameKey(column.header) === nameKey(name));
  return isTaken ? texts.nameTaken(name) : '';
}

/** The totals that a column of this kind can have; all while the kind is not known. */
export function totalsOf(kind: WjGridColumnType | null): readonly WjGridAggregateName[] {
  switch (kind) {
    case 'number':
    case null:
      return NUMBER_TOTALS;
    case 'date':
      return DATE_TOTALS;
    default:
      return OTHER_TOTALS;
  }
}

/** An id that no column has. */
export function newId(taken: ReadonlySet<string>, now: number): string {
  let time = now;
  while (taken.has(idAt(time))) {
    time++;
  }
  return idAt(time);
}

function idAt(time: number): string {
  return `calculated-${time.toString(36)}`;
}
