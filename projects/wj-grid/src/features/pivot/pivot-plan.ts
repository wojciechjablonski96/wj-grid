import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { PivotPort } from '../../core/contracts/pivot-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { resolveColumn } from '../../core/logic/resolve-column';
import type { WjGridAggregate, WjGridAggregateName } from '../../core/model/wj-grid-aggregate';
import type { WjGridPivotValue } from '../../core/model/wj-grid-pivot';

type Column = WjGridResolvedColumn<unknown>;

/** What the cells of a made column show. */
export interface PivotValue {
  /** `null` for how many rows there are. */
  readonly columnId: string | null;
  /** `null` for the total of the column. */
  readonly aggregate: WjGridAggregateName | null;
  /** How it is called: "Hours", "Sum of Hours". */
  readonly name: string;
  /** The source column with this total. */
  readonly column: Column;
}

/** What takes effect of a `pivot` (#888, D3). */
export interface PivotPlan {
  /** The columns whose values become headers, the outermost first. */
  readonly columnFields: readonly Column[];
  /** At least one. */
  readonly values: readonly PivotValue[];
}

/** The fields and the values that the columns of the grid allow. */
export function pivotPlan(port: PivotPort, texts: WjGridPivotTexts): PivotPlan {
  const { columns = [], values = [] } = port.pivot() ?? {};
  const byId = port.columns();
  const rowFieldIds = new Set(port.rowFields().map(({ id }) => id));
  const columnFields = columns
    .filter((id) => !rowFieldIds.has(id))
    .map((id) => byId.get(id))
    .filter((column) => column?.source.groupable === true)
    .map((column) => column!);
  const shown = new Map<string, PivotValue>();
  for (const value of values) {
    const column = byId.get(value.columnId);
    const own = column?.source.aggregate;
    // The app decides what may be added up.
    const key = own && valueKey(value.columnId, value.aggregate ?? own);
    if (column && key && !shown.has(key)) {
      shown.set(key, valueOf(value, column, texts));
    }
  }
  return { columnFields, values: shown.size > 0 ? [...shown.values()] : [rowsOf(port, texts)] };
}

/** What tells a value from another: its column and its total. */
export function valueKey(columnId: string, total?: WjGridAggregate<unknown>): string {
  return JSON.stringify([columnId, total ? nameOf(total) : null]);
}

/** The name of a total; `null` for one that the app calculates. */
export function nameOf(aggregate: WjGridAggregate<unknown>): WjGridAggregateName | null {
  return typeof aggregate === 'function' ? null : aggregate;
}

/** A value of a column that has a total. */
export function valueOf(
  { columnId, aggregate }: WjGridPivotValue,
  column: Column,
  texts: WjGridPivotTexts,
): PivotValue {
  const own = column.source.aggregate!;
  const total = aggregate ?? own;
  const { header } = column;
  return {
    columnId,
    aggregate: aggregate ?? null,
    name: typeof total === 'function' ? header : texts.valueOf(total, header),
    column: {
      ...column,
      source: {
        ...column.source,
        aggregate: total,
        aggregateFormat: suitsFormat(total, own) ? column.source.aggregateFormat : undefined,
      },
    },
  };
}

/** The totals that are an amount of what the column has, as the count of its values is not. */
const AMOUNTS: ReadonlySet<unknown> = new Set(['sum', 'average', 'min', 'max']);

/** Whether the format that the app made for the total of a column is right for another one (D5). */
function suitsFormat(total: WjGridAggregate<unknown>, own: WjGridAggregate<unknown>): boolean {
  return total === own || (AMOUNTS.has(total) && AMOUNTS.has(own));
}

/** Without values the cells say how many rows there are, blank or not. */
export function rowsOf(
  { intl }: Pick<PivotPort, 'intl'>,
  { rows: header }: WjGridPivotTexts,
): PivotValue {
  const column: WjGridColumn<unknown> = {
    id: '',
    header,
    type: 'number',
    sortable: true,
    resizable: true,
    aggregate: (_, rows) => rows.length,
  };
  return {
    columnId: null,
    aggregate: null,
    name: header,
    column: resolveColumn<unknown, WjGridColumn<unknown>>(column, intl.locale(), intl.texts()),
  };
}
