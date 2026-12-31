import type { ChartCells, ChartColumn, ChartRow, ChartSource } from './chart-cells';

/** A formula that is wrong, in the values of a {@link TestRow}. */
export const WRONG = Symbol('wrong');

export interface TestRow {
  readonly key: unknown;
  readonly values: Readonly<Record<string, unknown>>;
  readonly groupKeys?: readonly unknown[];
  readonly names?: readonly string[];
}

/** A column by its id, which is its header too, or with more to say. */
export type TestColumn = string | (Partial<ChartColumn> & Pick<ChartColumn, 'id'>);

/** A grid with these columns and rows. */
export function chartSource(columns: readonly TestColumn[], rows: readonly TestRow[]): ChartSource {
  return {
    columns: columns.map(columnOf),
    rowsOf: (keys) => keys.flatMap((key) => rows.filter((row) => row.key === key).map(rowOf)),
  };
}

/** All the cells of a grid made with {@link chartSource}. */
export function allCells(columns: readonly TestColumn[], rows: readonly TestRow[]): ChartCells {
  return { rowKeys: rows.map(({ key }) => key), columnIds: columns.map((c) => columnOf(c).id) };
}

/** Rows of the app from lists of values, one for each column, with the keys 1, 2, 3. */
export function rowsOf(
  ids: readonly string[],
  ...lists: readonly (readonly unknown[])[]
): TestRow[] {
  return lists.map((list, index) => ({
    key: index + 1,
    values: Object.fromEntries(ids.map((id, at) => [id, list[at]])),
  }));
}

/** A group with its totals: its key is its names, joined. */
export function groupRow(
  names: readonly string[],
  values: Readonly<Record<string, unknown>>,
): TestRow {
  const groupKeys = names.slice(1).map((_, index) => names.slice(0, index + 1).join('/'));
  return { key: names.join('/'), names, groupKeys, values };
}

function columnOf(column: TestColumn): ChartColumn {
  const given = typeof column === 'string' ? { id: column } : column;
  return { names: [given.id], isRowHeader: false, isShown: true, parts: new Set(), ...given };
}

function rowOf({ key, values, groupKeys = [], names }: TestRow): ChartRow {
  return {
    key,
    groupKeys,
    names: names ?? null,
    cell: (id) =>
      values[id] === WRONG
        ? { value: null, isWrong: true }
        : { value: values[id] ?? null, isWrong: false },
    text: (id) => textOf(values[id]),
  };
}

/** Numbers are written with a unit, so that a text is never taken for the number itself. */
function textOf(value: unknown): string {
  if (value === WRONG) {
    return '#ERROR';
  }
  return typeof value === 'number' ? `${value} km` : `${value ?? ''}`;
}
