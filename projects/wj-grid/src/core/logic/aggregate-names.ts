import type { WjGridAggregateName } from '../model/wj-grid-aggregate';

const NAMES: ReadonlySet<unknown> = new Set<WjGridAggregateName>([
  'sum',
  'count',
  'min',
  'max',
  'average',
]);

/** Whether a value, maybe from storage, names a total of the grid. */
export function isAggregateName(value: unknown): value is WjGridAggregateName {
  return NAMES.has(value);
}
