import type { GroupKey, GroupRow } from './group-rows';

/** The row under those of an open group, with their totals (#285, D6). */
export class GroupFooter<T> {
  constructor(
    readonly key: GroupKey,
    readonly group: GroupRow<T>,
  ) {}
}
