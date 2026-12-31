import { GroupEnd } from './group-end';
import type { GroupKey, GroupRow } from './group-rows';

/** The last row of a pivot: the totals of all the rows, held as one group (#888, D12). */
export class TotalRow<T> extends GroupEnd<T> {
  readonly kind = 'total';

  constructor(
    key: GroupKey,
    group: GroupRow<T>,
    /** What its first cell says. */
    readonly label: string,
  ) {
    super(key, group);
  }
}
