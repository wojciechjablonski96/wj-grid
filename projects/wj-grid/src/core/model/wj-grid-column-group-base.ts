import type { WjGridClass } from './wj-grid-class';

/**
 * What a column group is in every version of the grid, whatever the framework (#797). An app uses
 * the group of its framework, {@link WjGridColumnGroup} in Angular, which says what a template is.
 */
export interface WjGridColumnGroupBase<LabelTemplate = unknown> {
  /** Unique among the groups; columns and child groups name it. */
  readonly id: string;
  /** The group's header text, already translated by the app. */
  readonly header: string;
  /**
   * Classes for the group's header cell, on every piece of a split group, for colour, background,
   * font and borders. They must not change height, padding, position or `overflow` (a pinned
   * header is sticky and opaque), and must not reuse the grid's own class names: `cell`,
   * `group-cell`, `header`, `stuck`, `pin-edge`, `moving`, `resizable`, `resizing`, `has-menu`,
   * `sortable`. A state is styled from the attributes the cell already has (`aria-expanded`,
   * `data-pin`).
   */
  readonly headerCellClass?: WjGridClass;
  /**
   * What the header means, already translated: shown in the grid's tooltip when the pointer
   * rests on the header or it takes focus, under the full header text when that is cut off, and
   * read by screen readers as the header's description. Touch has no hover, so it adds to the
   * header and never replaces it. `''` means none; a description equal to `header` is ignored,
   * with a warning in development.
   */
  readonly headerDescription?: string;
  /**
   * A template for the group's header text, for a badge or an icon next to it (#451). It must
   * show `header` as text, first (WCAG 2.5.3, Label in Name). A long one wraps, and the header row
   * grows with it. It is shown only: screen readers read `header`, nothing in it takes focus, and
   * a press on it is a press on the group cell (sort, drag, menu and resize keep working). A
   * focusable element in it gets a warning in development. The chooser and the menus show
   * `header`, never the template.
   */
  readonly label?: LabelTemplate;
  /**
   * The id of the enclosing group, which is drawn in the header row above. A group without one
   * is drawn in the top header row. An unknown id, or a cycle, ends the chain, with a warning in
   * development.
   */
  readonly parent?: string;
  /**
   * Whether the group starts open, before the user toggles it: it matters only to a group with
   * a column whose `showWhen` is `'open'` or `'closed'`. The grid's `openColumnGroups` wins over
   * it, by group id, so a renamed id loses the state the app saved. Default `false`: closed.
   */
  readonly openByDefault?: boolean;
  /**
   * Whether the group's columns stay together when columns move (#447): no move puts another
   * column between them or takes one of them out, and the user moves the whole group from its
   * header cell or its "Move group" menu item. Default `false`. Not inherited: an inner group is
   * kept together only when it says so.
   *
   * It governs moves only: pinning a member, hiding it and collapse still split or shrink the
   * group. A saved `order` that splits a kept group is shown with the group in one run, and the
   * first confirmed move writes that gathered order.
   */
  readonly keepTogether?: boolean;
}
