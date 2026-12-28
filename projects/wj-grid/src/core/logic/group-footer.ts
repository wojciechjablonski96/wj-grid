import { GroupEnd } from './group-end';

/** The row under those of an open group, with their totals (#285, D6). */
export class GroupFooter<T> extends GroupEnd<T> {
  readonly kind = 'footer';
}
