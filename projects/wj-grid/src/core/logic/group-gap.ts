import { GroupEnd } from './group-end';

/** The row that stands for what is not loaded of an open group (#785, D5). */
export class GroupGap<T> extends GroupEnd<T> {
  readonly kind = 'gap';
}
