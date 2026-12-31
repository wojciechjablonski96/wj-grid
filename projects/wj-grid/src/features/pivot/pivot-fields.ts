import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { PivotPort } from '../../core/contracts/pivot-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { totalsOf } from '../../core/logic/aggregate-names';
import type { WjGridAggregateName } from '../../core/model/wj-grid-aggregate';
import type { WjGridPivotValue } from '../../core/model/wj-grid-pivot';
import { type PivotValue, nameOf, pivotPlan, valueKey } from './pivot-plan';

type Column = WjGridResolvedColumn<unknown>;

/** The lists of the panel, by what a field of each becomes (#888, D17). */
export type PivotListName = keyof WjGridPivotTexts['listNames'];

/** A total that people can choose; empty for that of the app, which has no name. */
export type PivotTotalName = WjGridAggregateName | '';

/** A way to total a value. */
export interface PivotTotal {
  readonly name: PivotTotalName;
  readonly label: string;
  readonly isChosen: boolean;
  /** Another value of the same column has it. */
  readonly isTaken: boolean;
}

/** A field in a list. */
export interface PivotField {
  /** What it is known by in its list: the id of the column, or `valueKey`. */
  readonly key: string;
  /** Like `key`, but the same when the total of a value changes, so that its controls stay. */
  readonly track: string;
  readonly header: string;
  /** How its buttons call it: "Sum of Hours", as a column can be there with two totals. */
  readonly name: string;
  /** What its total is of: its header, with a number from the second total of a column on. */
  readonly totalled: string;
  /** The ways to total it; none but for a value. */
  readonly totals: readonly PivotTotal[];
}

export interface PivotList {
  readonly name: PivotListName;
  /** Those that have an effect, in their order. */
  readonly fields: readonly PivotField[];
  /** The columns to add. */
  readonly offers: readonly Column[];
}

/** The three lists of the panel. */
export function pivotLists(port: PivotPort, texts: WjGridPivotTexts): readonly PivotList[] {
  const columns = [...port.columns().values()];
  const rowFields = port.rowFields();
  const plan = pivotPlan(port, texts);
  const used = new Set([...rowFields, ...plan.columnFields].map(({ id }) => id));
  const free = columns.filter(({ id, source }) => source.groupable === true && !used.has(id));
  const values = plan.values.filter(({ columnId }) => columnId !== null);
  return [
    { name: 'rows', fields: rowFields.map((column) => groupField(column)), offers: free },
    {
      name: 'columns',
      fields: plan.columnFields.map((column) => groupField(column)),
      offers: free,
    },
    {
      name: 'values',
      fields: values.map((value, index) => valueField(port, values, index, texts)),
      offers: columns.filter((column) => freeValue(port, column.id) !== null),
    },
  ];
}

/** A column as a value, with its own total or the first one that it does not have yet. */
export function freeValue(port: PivotPort, columnId: string): WjGridPivotValue | null {
  const column = port.columns().get(columnId);
  if (!column?.source.aggregate) {
    return null;
  }
  const taken = takenTotals(port, column);
  const free = [ownTotal(column), ...totalsOf(column.source.type ?? 'text')].find(
    (name) => !taken.has(name),
  );
  return free === undefined ? null : valueWith(column, free);
}

/** The value of a column with a total; its own one stays that of the column, if the app changes it. */
export function valueWith(column: Column, total: PivotTotalName): WjGridPivotValue {
  return total === '' || total === ownTotal(column)
    ? { columnId: column.id }
    : { columnId: column.id, aggregate: total };
}

function ownTotal({ source }: Column): PivotTotalName {
  return nameOf(source.aggregate!) ?? '';
}

function takenTotals(port: PivotPort, column: Column): ReadonlySet<PivotTotalName> {
  const values = port.pivot()?.values.filter(({ columnId }) => columnId === column.id) ?? [];
  return new Set(values.map(({ aggregate }) => aggregate ?? ownTotal(column)));
}

function groupField({ id, header }: Column): PivotField {
  return { key: id, track: id, header, name: header, totalled: header, totals: [] };
}

function valueField(
  port: PivotPort,
  values: readonly PivotValue[],
  index: number,
  texts: WjGridPivotTexts,
): PivotField {
  const { columnId, name, column: withTotal } = values[index];
  const column = port.columns().get(columnId!)!;
  const nth = values.slice(0, index).filter((other) => other.columnId === columnId).length;
  const chosen = ownTotal(withTotal);
  return {
    key: valueKey(column.id, withTotal.source.aggregate!),
    track: JSON.stringify([columnId, nth]),
    header: column.header,
    name,
    totalled: nth === 0 ? column.header : `${column.header} (${nth + 1})`,
    totals: totalChoices(column, chosen, takenTotals(port, column), texts),
  };
}

/** Its own total, those of its type, and any that the app gave it. */
function totalChoices(
  column: Column,
  chosen: PivotTotalName,
  taken: ReadonlySet<PivotTotalName>,
  texts: WjGridPivotTexts,
): readonly PivotTotal[] {
  const names = new Set([ownTotal(column), ...taken, ...totalsOf(column.source.type ?? 'text')]);
  return (['', ...totalsOf(null)] as const)
    .filter((name) => names.has(name))
    .map((name) => ({
      name,
      label: name === '' ? texts.customTotal : texts.totals[name],
      isChosen: name === chosen,
      isTaken: name !== chosen && taken.has(name),
    }));
}
