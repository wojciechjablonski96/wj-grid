/**
 * A column group: a named header over the columns that name it in `columnGroup`, and over its
 * child groups. Plain data, in the grid's `columnGroups`.
 *
 * Group ids are their own namespace: a group may share an id with a column, and `order`,
 * `visibility`, `pinning` and `widths` never hold group ids. A group is drawn over the shown
 * columns only: a group whose columns are all hidden is not drawn, and a group cut by a moved
 * column or by a pin side is drawn once per piece, each with the same header.
 *
 * @example A two-level header: "People" over "Contact" and the "Name" column. "Contact" is
 * kept together: Phone and Email move as one block, and no column moves between them.
 * ```ts
 * const groups: readonly WjGridColumnGroup[] = [
 *   { id: 'people', header: 'People' },
 *   { id: 'contact', header: 'Contact', parent: 'people', keepTogether: true },
 * ];
 * const columns: readonly WjGridColumn<Person>[] = [
 *   { id: 'name', header: 'Name', field: 'name', columnGroup: 'people' },
 *   { id: 'phone', header: 'Phone', field: 'phone', columnGroup: 'contact' },
 *   { id: 'email', header: 'Email', field: 'email', columnGroup: 'contact' },
 * ];
 * ```
 */
export interface WjGridColumnGroup {
  /** Unique among the groups; columns and child groups name it. */
  readonly id: string;
  /** The group's header text, already translated by the app. */
  readonly header: string;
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
  readonly initiallyOpen?: boolean;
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
