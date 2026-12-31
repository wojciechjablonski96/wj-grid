import { GroupEnd } from './group-end';
import type { GroupKey } from './group-rows';
import type { ContentKey } from './content-key';

/** The row that stands for what is not loaded of an open group (#785, D5). */
export class GroupGap<T> extends GroupEnd<T> {
  readonly kind = 'gap';

  /** What to ask the server for. */
  get contentKey(): ContentKey {
    return this.group.key.path;
  }

  /** The key of the row it is under. */
  get parentKey(): GroupKey {
    return this.group.key;
  }
}
