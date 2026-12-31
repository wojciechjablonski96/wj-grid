import type { GroupKey } from './group-rows';
import type { TreeRow } from './row-tree';
import type { ContentKey } from './content-key';

/** The row that stands for what is not here of the rows under an open one (#885, D11). */
export class TreeGap<T> {
  constructor(
    /** An object as the key of a group is, so it never equals a `rowId`. */
    readonly key: GroupKey,
    /** The row that the missing ones are under. */
    readonly parent: TreeRow<T>,
  ) {}

  /** What to ask the server for: the id of a row is a string or a number. */
  get contentKey(): ContentKey {
    return this.parent.key as ContentKey;
  }

  /** The key of the row it is under. */
  get parentKey(): unknown {
    return this.parent.key;
  }
}
