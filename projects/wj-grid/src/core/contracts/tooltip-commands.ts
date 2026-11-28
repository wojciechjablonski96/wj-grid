/** What `CellTooltip` lets the other owners do with the cell tooltip. */
export interface TooltipCommands {
  /** The truncated cell or header text under `target`, or null. */
  tooltipTarget(target: EventTarget | null): HTMLElement | null;
  /** Shows the tooltip for `cell`; `byFocus` makes it follow the cell when the grid scrolls. */
  showTooltip(cell: HTMLElement, byFocus: boolean): void;
  /** Hides the tooltip at once. */
  hideTooltip(): void;
  /** Hides the tooltip when one is open or pending. */
  hideIfOpen(): void;
}
