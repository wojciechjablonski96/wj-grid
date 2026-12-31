import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CalculatedColumnsPort } from '../../core/contracts/calculated-columns-port';
import type { WjGridCalculatedTexts } from '../../core/i18n/calculated-texts';
import { isControlColumn } from '../../core/logic/control-columns';
import { decimalSignOf } from '../../core/logic/decimal-sign';
import type { CheckResult } from '../../core/logic/expression-check';
import { expressionFunctions } from '../../core/logic/expression-functions';
import type { ExpressionNotation } from '../../core/logic/expression-notation';
import { type ExpressionColumn, checkExpressions } from '../../core/logic/expression-set';
import type { ExpressionToken } from '../../core/logic/expression-tokens';
import { cellReader } from '../../core/logic/expression-values';
import { resolveColumn } from '../../core/logic/resolve-column';
import { dayOf } from '../../core/logic/value-key';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';

type Column = WjGridColumn<unknown>;

/** What the columns are made from: nothing that comes from all the columns of the grid. */
export type GridSide = Pick<
  CalculatedColumnsPort,
  'appColumns' | 'list' | 'isRemote' | 'isPinnedRow' | 'intl'
>;

/** How the app changes a calculated column (#886, D10). */
export type ChangeColumn = (column: Column, calculated: WjGridCalculatedColumn) => Column;

/** What the component has for its columns. */
export interface CalculationOptions {
  readonly texts: WjGridCalculatedTexts;
  readonly change: ChangeColumn;
}

/** What an expression can use, and how it is written. */
export interface Calculation {
  readonly port: GridSide;
  readonly options: CalculationOptions;
  /** The entries that are columns of the grid. */
  readonly list: readonly WjGridCalculatedColumn[];
  /** The columns of the app with something to calculate with. */
  readonly usable: readonly Column[];
  readonly notation: ExpressionNotation;
  readonly abilities: Partial<Column>;
}

/** What a calculated column can do when a column of the app can (D10). */
const ABILITIES = ['resizable', 'hideable'] as const;
/** The same, unless a server has the rows: it does not know the column (D15). */
const ABILITIES_ON_ROWS = ['sortable', 'filterable', 'groupable'] as const;

/** What a grid gives to the expressions of its list (#886, D2, D4). */
export function calculationOf(port: GridSide, options: CalculationOptions): Calculation {
  const appColumns = port.appColumns();
  const repeated = repeatedIds(appColumns, port.list());
  const list = port.list().filter(({ id }) => !repeated.includes(id));
  const usable = appColumns.filter(isUsable);
  return {
    port,
    options,
    list,
    usable,
    notation: { decimal: decimalSignOf(port.intl.locale()), columns: [...usable, ...list] },
    abilities: abilitiesOf(appColumns, port.isRemote()),
  };
}

/** The ids of the list that the app has given to its own columns, which win (D2). */
export function repeatedIds(
  appColumns: readonly Column[],
  list: readonly WjGridCalculatedColumn[],
): readonly string[] {
  const ids = new Set(appColumns.map(({ id }) => id));
  return list.map(({ id }) => id).filter((id) => ids.has(id));
}

/** Checks expressions that may use each other: what each gives, or what is wrong in it. */
export function checkAll(
  { port: { intl }, usable }: Calculation,
  entries: readonly { readonly id: string; readonly tokens: readonly ExpressionToken[] }[],
): ReadonlyMap<string, CheckResult<unknown>> {
  const locale = intl.locale();
  const texts = intl.texts();
  const expressionColumn = (column: Column): ExpressionColumn<unknown> => {
    const kind = column.type ?? 'text';
    const { value, text } = resolveColumn(column, locale, texts);
    return { kind, value: cellReader(kind, value, text) };
  };
  return checkExpressions(
    entries,
    new Map(usable.map((column) => [column.id, expressionColumn(column)])),
    expressionFunctions({ locale, yes: texts.yes, no: texts.no, today: dayOf(new Date()) }),
  );
}

/** Whether a column has something to calculate with. */
function isUsable(column: Column): boolean {
  return !isControlColumn(column) && (column.value ?? column.field) !== undefined;
}

function abilitiesOf(appColumns: readonly Column[], isRemote: boolean): Partial<Column> {
  const abilities = isRemote ? ABILITIES : [...ABILITIES, ...ABILITIES_ON_ROWS];
  return Object.fromEntries(
    abilities
      .filter((ability) => appColumns.some((column) => column[ability]))
      .map((ability) => [ability, true]),
  );
}
