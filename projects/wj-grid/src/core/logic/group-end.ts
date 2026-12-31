import type { GroupKey, GroupRow } from './group-rows';

/** A row that the grid adds at the end of a group (#785, D5). */
export abstract class GroupEnd<T> {
  /** What it is: the types of its kinds would be the same without it. */
  abstract readonly kind: 'footer' | 'gap' | 'total';

  constructor(
    readonly key: GroupKey,
    readonly group: GroupRow<T>,
  ) {}
}
