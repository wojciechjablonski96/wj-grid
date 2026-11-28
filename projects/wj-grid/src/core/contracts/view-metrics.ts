/** What the grid's view measures for the features; late-bound, as the view is built last. */
export interface ViewMetrics {
  /** The rows in one page, for PageUp and PageDown. */
  pageRows(): number;
}
