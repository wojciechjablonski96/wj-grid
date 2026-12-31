import { ORDER_OPERATORS, TEXT_OPERATORS } from '../logic/filter-rows';
import type { WjGridColumnBase, WjGridFilterValue } from '../model/wj-grid-column-base';

/** What a field of an item of `filters` holds. */
export type FieldKind = 'number' | 'day' | 'flag' | 'texts' | 'keys';

/** One way to filter: a branch of the schema, and what `read` takes (#894, D5). */
export interface FilterBranch {
  readonly description: string;
  readonly columnIds: readonly string[];
  readonly operators: readonly string[];
  /** The fields after the column and the operator. */
  readonly fields: Readonly<Record<string, FieldKind>>;
  /** What a field of `keys` can hold. */
  readonly keys: readonly string[];
}

type Column = WjGridColumnBase<never>;

/** The values that the model may know, by column id. */
type KnownValues = ReadonlyMap<string, readonly WjGridFilterValue[]>;

const BETWEEN = ['between'];
const COMPARING = [...ORDER_OPERATORS].filter((operator) => operator !== 'between');

/** The branches that at least one of the columns needs. */
export function filterBranches(
  columns: readonly Column[],
  known: KnownValues,
): readonly FilterBranch[] {
  const free = columns.filter(({ id }) => !known.has(id));
  const ofType = (type: string): readonly Column[] =>
    free.filter((column) => (column.type ?? 'text') === type);
  const numbers = ofType('number');
  const dates = ofType('date');
  const booleans = ofType('boolean').filter(({ valueKey }) => valueKey === undefined);
  return [
    branch(
      'Text that has any of the values; none of them for notContains and notEquals.',
      ofType('text'),
      [...TEXT_OPERATORS],
      { values: 'texts' },
    ),
    branch('Compared with one number.', numbers, COMPARING, { value: 'number' }),
    branch('Between two numbers, both included.', numbers, BETWEEN, {
      value: 'number',
      to: 'number',
    }),
    branch('Compared with one day, YYYY-MM-DD.', dates, COMPARING, { value: 'day' }),
    branch('Between two days, YYYY-MM-DD, both included.', dates, BETWEEN, {
      value: 'day',
      to: 'day',
    }),
    branch('Whether it is true or false.', booleans, ['is'], { value: 'flag' }),
    ...columns.flatMap((column) => valuesBranch(column, known)),
    branch('Whether there is a value.', columns, ['blank', 'notBlank'], {}),
  ].filter(({ columnIds }) => columnIds.length > 0);
}

function valuesBranch(column: Column, known: KnownValues): readonly FilterBranch[] {
  const values = known.get(column.id);
  if (!values) {
    return [];
  }
  const names = values.map(({ key, label }) => `${key} (${JSON.stringify(label)})`);
  const description = `One of these values: ${names.join(', ')}.`;
  const keys = values.flatMap(({ key }) => key ?? []);
  return [branch(description, [column], ['oneOf'], { values: 'keys' }, keys)];
}

function branch(
  description: string,
  columns: readonly Column[],
  operators: readonly string[],
  fields: FilterBranch['fields'],
  keys: readonly string[] = [],
): FilterBranch {
  return { description, columnIds: columns.map(({ id }) => id), operators, fields, keys };
}
