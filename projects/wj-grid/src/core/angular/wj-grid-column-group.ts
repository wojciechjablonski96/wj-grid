import type { TemplateRef } from '@angular/core';
import type { WjGridColumnGroupBase } from '../model/wj-grid-column-group-base';
import type { WjGridColumnGroupLabelContext } from './wj-grid-column-group-label-context';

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
 *
 * @example A described, styled group: the description shows in the tooltip and is read by
 * screen readers; the class colours every piece of the group.
 * ```ts
 * const groups: readonly WjGridColumnGroup[] = [
 *   {
 *     id: 'q1',
 *     header: 'Q1',
 *     headerDescription: 'January to March, net of returns',
 *     headerCellClass: 'quarter',
 *   },
 * ];
 * ```
 *
 * @example A group label with a count badge: the template shows the header text, then the badge.
 * ```html
 * <ng-template #alerts let-header let-open="isOpen">
 *   {{ header }} <span class="badge">{{ count() }}</span>
 * </ng-template>
 * ```
 * ```ts
 * readonly alerts = viewChild.required<TemplateRef<WjGridColumnGroupLabelContext>>('alerts');
 * readonly groups = computed(() => [{ id: 'alerts', header: 'Alerts', label: this.alerts() }]);
 * ```
 */
export interface WjGridColumnGroup extends WjGridColumnGroupBase<
  TemplateRef<WjGridColumnGroupLabelContext>
> {
  /**
   * A template for the group's header text, for a badge or an icon next to it (#451). It must
   * show `header` as text, first (WCAG 2.5.3, Label in Name). A long one wraps, and the header row
   * grows with it. It is shown only: screen readers read `header`, nothing in it takes focus, and
   * a press on it is a press on the group cell (sort, drag, menu and resize keep working). A
   * focusable element in it gets a warning in development. The chooser and the menus show
   * `header`, never the template.
   */
  readonly label?: TemplateRef<WjGridColumnGroupLabelContext>;
}
