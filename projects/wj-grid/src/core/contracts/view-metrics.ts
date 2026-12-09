/** What the grid's view measures for the features; late-bound, as the view is built last. */
export interface ViewMetrics {
  /** The logical row PageUp (-1) or PageDown (1) lands on from logical row `row`. */
  pageTarget(row: number, direction: 1 | -1): number;
  /** Whether logical row `row` stays in view while the data rows scroll (#270, D9). */
  inStuckRow(row: number): boolean;
}
