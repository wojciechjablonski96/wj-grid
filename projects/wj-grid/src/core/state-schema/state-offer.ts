import { canHide } from '../logic/can-hide';
import { isControlColumn } from '../logic/control-columns';
import { ownValue } from '../logic/own-value';
import { alwaysShownId } from '../logic/shown-columns';
import type { WjGridColumnBase, WjGridFilterValue } from '../model/wj-grid-column-base';
import type { WjGridStatePart, WjGridStateSchemaOptions } from '../model/wj-grid-state-schema';
import { type FilterBranch, filterBranches } from './filter-branches';

type Column = WjGridColumnBase<never>;

/** What a model can change, and in which columns (#894, D2, D3). */
export interface StateOffer {
  /** The columns that a part names, in the order of the app. */
  readonly columns: readonly Column[];
  /** The ids of the columns of each part, only for the parts that are offered. */
  readonly ids: Readonly<Partial<Record<WjGridStatePart, readonly string[]>>>;
  /** The ways to filter. */
  readonly branches: readonly FilterBranch[];
  /** The values that the model may know, by column id. */
  readonly values: ReadonlyMap<string, readonly WjGridFilterValue[]>;
  /** The column that never hides, when the model may know it. */
  readonly alwaysShown: string | undefined;
  readonly hints: Readonly<Record<string, string>>;
  readonly maxSortKeys: number;
}

/** What the columns allow, less what the app takes away. */
export function stateOffer(
  columns: readonly Column[],
  { parts, without = [], values = {}, hints = {}, maxSortKeys }: WjGridStateSchemaOptions,
): StateOffer {
  const usable = columns.filter(
    (column) => !isControlColumn(column) && !without.includes(column.id),
  );
  const always = alwaysShownId(columns);
  const byPart: Record<WjGridStatePart, readonly Column[]> = {
    sort: usable.filter(({ sortable }) => sortable),
    filters: usable.filter(({ filterable }) => filterable),
    groupBy: usable.filter(({ groupable }) => groupable),
    shownColumns: usable.filter((column) => canHide(column, always)),
  };
  const offered = (Object.keys(byPart) as WjGridStatePart[]).filter(
    (part) => byPart[part].length > 0 && (parts?.includes(part) ?? true),
  );
  const alwaysShown = offered.includes('shownColumns')
    ? usable.find(({ id }) => id === always)
    : undefined;
  const named = new Set([...offered.flatMap((part) => byPart[part]), alwaysShown]);
  const known = knownValues(byPart.filters, values);
  return {
    columns: usable.filter((column) => named.has(column)),
    ids: Object.fromEntries(offered.map((part) => [part, byPart[part].map(({ id }) => id)])),
    branches: offered.includes('filters') ? filterBranches(byPart.filters, known) : [],
    values: known,
    alwaysShown: alwaysShown?.id,
    hints,
    maxSortKeys: maxSortKeys ?? Infinity,
  };
}

/** The lists with something in them; blank has operators of its own, and a key counts once. */
function knownValues(
  columns: readonly Column[],
  values: NonNullable<WjGridStateSchemaOptions['values']>,
): ReadonlyMap<string, readonly WjGridFilterValue[]> {
  const lists = columns.map(({ id }): [string, readonly WjGridFilterValue[]] => {
    const list = ownValue(values, id) ?? [];
    return [id, list.filter(({ key }, index) => key !== null && isFirst(list, key, index))];
  });
  return new Map(lists.filter(([, list]) => list.length > 0));
}

function isFirst(list: readonly WjGridFilterValue[], key: string, index: number): boolean {
  return list.findIndex((value) => value.key === key) === index;
}
