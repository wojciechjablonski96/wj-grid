import type { WjGridColumnGroup } from './wj-grid-column-group';

/**
 * What a group's `label` template receives (#451, D9): the same for every piece of a split
 * group.
 */
export interface WjGridColumnGroupLabelContext {
  /** The group's header text: the template must show it (WCAG 2.5.3, Label in Name). */
  readonly $implicit: string;
  /** The declared group. */
  readonly group: WjGridColumnGroup;
  /** Whether the group is open; null when collapse does not apply to it. */
  readonly isOpen: boolean | null;
}
