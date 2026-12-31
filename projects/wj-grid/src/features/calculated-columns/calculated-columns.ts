import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CalculatedColumnsPort } from '../../core/contracts/calculated-columns-port';
import type { WjGridCalculatedTexts } from '../../core/i18n/calculated-texts';
import { isControlColumn } from '../../core/logic/control-columns';
import { decimalSignOf } from '../../core/logic/decimal-sign';
import type { CheckResult } from '../../core/logic/expression-check';
import { expressionFunctions } from '../../core/logic/expression-functions';
import {
  type ExpressionNotation,
  shownExpression,
  storedTokens,
} from '../../core/logic/expression-notation';
import { type ExpressionColumn, checkExpressions } from '../../core/logic/expression-set';
import { parseExpression } from '../../core/logic/expression-tree';
import { cellReader } from '../../core/logic/expression-values';
import { resolveColumn } from '../../core/logic/resolve-column';
import { dayOf } from '../../core/logic/value-key';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import { problemText } from './problem-text';

type Column = WjGridColumn<unknown>;
type Port = Omit<CalculatedColumnsPort, 'bind'>;

/** How the app changes a calculated column (#886, D10). */
export type ChangeColumn = (column: Column, calculated: WjGridCalculatedColumn) => Column;

/** What the component has for its columns. */
interface ColumnOptions {
  readonly texts: WjGridCalculatedTexts;
  readonly change: ChangeColumn;
}

/** The most characters of an expression in the description of a header. */
const MOST_DESCRIBED = 200;

/** What a calculated column can do when a column of the app can (D10). */
const ABILITIES = ['resizable', 'hideable'] as const;
/** The same, unless a server has the rows: it does not know the column (D15). */
const ABILITIES_ON_ROWS = ['sortable', 'filterable', 'groupable'] as const;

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
export function calculatedColumns(port: Port, options: ColumnOptions): readonly Column[] {
  const appColumns = port.appColumns();
  const repeated = repeatedIds(appColumns, port.list());
  const list = port.list().filter(({ id }) => !repeated.includes(id));
  if (list.length === 0) {
    return [];
  }
  const usable = appColumns.filter(isUsable);
  const results = resultsOf(list, usable, port.intl);
  const notation: ExpressionNotation = {
    decimal: decimalSignOf(port.intl.locale()),
    columns: [...usable, ...list],
  };
  const abilities = abilitiesOf(appColumns, port.isRemote());
  return list.map((calculated) => {
    const result = results.get(calculated.id)!;
    const column = {
      ...abilities,
      ...columnOf(calculated, result, port),
      headerDescription: descriptionOf(calculated, result, notation, options.texts),
    };
    return ownedByGrid(options.change(column, calculated), column, 'problem' in result);
  });
}

/** The ids of the list that the app has given to its own columns, which win (D2). */
export function repeatedIds(
  appColumns: readonly Column[],
  list: readonly WjGridCalculatedColumn[],
): readonly string[] {
  const ids = new Set(appColumns.map(({ id }) => id));
  return list.map(({ id }) => id).filter((id) => ids.has(id));
}

/** Whether a column has something to calculate with. */
function isUsable(column: Column): boolean {
  return !isControlColumn(column) && (column.value ?? column.field) !== undefined;
}

function resultsOf(
  list: readonly WjGridCalculatedColumn[],
  usable: readonly Column[],
  intl: Port['intl'],
): ReadonlyMap<string, CheckResult<unknown>> {
  const locale = intl.locale();
  const texts = intl.texts();
  const expressionColumn = (column: Column): ExpressionColumn<unknown> => {
    const kind = column.type ?? 'text';
    const { value, text } = resolveColumn(column, locale, texts);
    return { kind, value: cellReader(kind, value, text) };
  };
  return checkExpressions(
    list.map(({ id, expression }) => ({ id, tokens: storedTokens(expression) })),
    new Map(usable.map((column) => [column.id, expressionColumn(column)])),
    expressionFunctions({ locale, yes: texts.yes, no: texts.no, today: dayOf(new Date()) }),
  );
}

function abilitiesOf(appColumns: readonly Column[], isRemote: boolean): Partial<Column> {
  const abilities = isRemote ? ABILITIES : [...ABILITIES, ...ABILITIES_ON_ROWS];
  return Object.fromEntries(
    abilities
      .filter((ability) => appColumns.some((column) => column[ability]))
      .map((ability) => [ability, true]),
  );
}

function columnOf(
  { id, header, expression, aggregate }: WjGridCalculatedColumn,
  result: CheckResult<unknown>,
  port: Port,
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
  notation: ExpressionNotation,
  texts: WjGridCalculatedTexts,
): string {
  if ('problem' in result) {
    return texts.cannotCalculate(problemText(result.problem, expression, notation, texts));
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
  return { ...given, ...NEVER_CALCULATED, ...written, id, type, value };
}
