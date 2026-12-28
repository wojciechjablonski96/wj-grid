import { WjGridCellChange } from '@wojciechjablonski/grid-angular';

/**
 * The rows with the new values, for columns whose `id` is the name of a field. An emptied number or
 * date comes as `null`: refuse it with `validate` where your rows need a value.
 */
export function withValues<T extends { readonly id: number }>(
  rows: readonly T[],
  changes: readonly WjGridCellChange<T>[],
): readonly T[] {
  const valuesById = new Map<number, Record<string, unknown>>();
  for (const { row, columnId, value } of changes) {
    valuesById.set(row.id, { ...valuesById.get(row.id), [columnId]: value });
  }
  return rows.map((row) => (valuesById.has(row.id) ? { ...row, ...valuesById.get(row.id) } : row));
}
