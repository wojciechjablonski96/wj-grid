import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CheckResult } from '../../core/logic/expression-check';
import { shownExpression, storedTokens } from '../../core/logic/expression-notation';
import { parseExpression } from '../../core/logic/expression-tree';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import {
  type Calculation,
  type CalculationOptions,
  type GridSide,
  calculationOf,
  checkAll,
} from './calculation';
import { problemText } from '../../core/logic/problem-text';

type Column = WjGridColumn<unknown>;

/**
 * In rem: people write the header and nobody chooses a width for it, so it has more room than a
 * column of the app has by default, next to the arrow of the sort and the menu (D10).
 */
const LEAST_WIDTH = 8;

/** The most characters of an expression in the description of a header. */
const MOST_DESCRIBED = 200;

/** What would make it a column to edit, or one of the grid's own (D10). */
const NEVER_CALCULATED = {
  field: undefined,
  editable: undefined,
  editor: undefined,
  parse: undefined,
  validate: undefined,
  rowSelector: undefined,
  rowHandle: undefined,
  rowNumber: undefined,
} satisfies Partial<Column>;

/** The columns of the list, for the grid (#886, D2). */
export function calculatedColumns(port: GridSide, options: CalculationOptions): readonly Column[] {
  if (port.list().length === 0) {
    return [];
  }
  const calculation = calculationOf(port, options);
  const results = checkAll(
    calculation,
    calculation.list.map(({ id, expression }) => ({ id, tokens: storedTokens(expression) })),
  );
  return calculation.list.map((calculated) =>
    calculatedColumn(calculated, results.get(calculated.id)!, calculation),
  );
}

/** One column, as the grid shows it. */
export function calculatedColumn(
  calculated: WjGridCalculatedColumn,
  result: CheckResult<unknown>,
  calculation: Calculation,
): Column {
  const column = {
    ...calculation.abilities,
    ...columnOf(calculated, result, calculation.port),
    headerDescription: descriptionOf(calculated, result, calculation),
  };
  const given = calculation.options.change(column, calculated);
  return ownedByGrid(given, column, 'problem' in result);
}

function columnOf(
  { id, header, expression, aggregate }: WjGridCalculatedColumn,
  result: CheckResult<unknown>,
  port: GridSide,
): Column {
  if ('problem' in result) {
    return { id, header, type: 'text', value: () => null };
  }
  return {
    id,
    header,
    type: result.kind,
    value: (row) => (port.isPinnedRow(row) ? null : result.value(row)),
    ...(isYear(expression) && { format: yearWriter(port.intl.locale()) }),
    ...(aggregate && !port.isRemote() && { aggregate }),
  };
}

/** Whether it is a year and nothing else: 2026, not 2,026 (D5). */
function isYear(expression: string): boolean {
  const parsed = parseExpression(storedTokens(expression));
  return 'tree' in parsed && parsed.tree.kind === 'call' && parsed.tree.name === 'YEAR';
}

function yearWriter(locale: string): (value: unknown) => string {
  const years = new Intl.NumberFormat(locale, { useGrouping: false });
  return (value) => years.format(value as number);
}

/** The expression as people read it, or why there is nothing in the cells (D9). */
function descriptionOf(
  { expression }: WjGridCalculatedColumn,
  result: CheckResult<unknown>,
  { notation, options: { texts } }: Calculation,
): string {
  if ('problem' in result) {
    const read = {
      text: expression,
      columns: notation.columns,
      shown: (piece: string) => shownExpression(piece, notation),
    };
    return texts.cannotCalculate(problemText(result.problem, read, texts));
  }
  const description = `= ${shownExpression(expression, notation)}`;
  return description.length > MOST_DESCRIBED
    ? `${description.slice(0, MOST_DESCRIBED - 1)}…`
    : description;
}

/** The column of the app, with what stays of the grid (D10). A wrong one has nothing to write. */
function ownedByGrid(given: Column, { id, type, value }: Column, isWrong: boolean): Column {
  const { format } = given;
  const written: Partial<Column> = isWrong
    ? { format: undefined, aggregate: undefined }
    : // A blank is no value: `format` of a currency would make a zero of it.
      { format: format && ((cell, row) => (cell === null ? '' : format(cell, row))) };
  const minWidth = leastWidthOf(given);
  return { ...given, ...NEVER_CALCULATED, ...written, minWidth, id, type, value };
}

/** A narrower column is one that the app wants. */
function leastWidthOf({ minWidth, width, maxWidth }: Column): number {
  return minWidth ?? Math.min(LEAST_WIDTH, width ?? LEAST_WIDTH, maxWidth ?? LEAST_WIDTH);
}
