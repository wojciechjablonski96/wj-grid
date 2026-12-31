import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import type { WjGridColumnType } from '../model/wj-grid-column-base';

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

const NUMBER_TOTALS = ['sum', 'average', 'min', 'max', 'count'] as const;
const DATE_TOTALS = ['min', 'max', 'count'] as const;
const OTHER_TOTALS = ['count'] as const;

/** The totals that a column of this kind can have; all while the kind is not known. */
export function totalsOf(kind: WjGridColumnType | null): readonly WjGridAggregateName[] {
  switch (kind) {
    case 'number':
    case null:
      return NUMBER_TOTALS;
    case 'date':
      return DATE_TOTALS;
    default:
      return OTHER_TOTALS;
  }
}
