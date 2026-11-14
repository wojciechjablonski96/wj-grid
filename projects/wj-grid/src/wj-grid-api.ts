/**
 * Commands an app can send to a grid (docs/designs/wj-grid-262-column-reorder.md, D11). The grid
 * emits this object once, through its `apiReady` output, after its first render:
 *
 * ```html
 * <wj-grid [columns]="columns" [rows]="rows" (apiReady)="gridApi = $event" />
 * <button type="button" (click)="gridApi?.openColumnChooser()">Columns</button>
 * ```
 *
 * `T` is the row type, as on the grid; later phases add members that use it. Calls after the
 * grid is destroyed do nothing.
 */
// T is unused until a later phase adds a member that takes rows; it keeps the type stable.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface WjGridApi<T> {
  /**
   * Opens the column chooser, as the Columns… menu item does. It ends a resize in progress and
   * closes an open header menu first. When the dialog closes, focus returns to the element that
   * had it when this was called. Does nothing when the chooser is already open, or when no column
   * is `hideable` and `reorderColumns` is off (a warning in dev mode).
   */
  openColumnChooser(): void;
}
