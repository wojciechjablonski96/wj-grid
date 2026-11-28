/** What opened the tooltip: a tooltip opened by focus follows its cell when the grid scrolls. */
export type TooltipSource = 'focus' | 'pointer';

/** What `CellTooltip` lets the other owners do with the cell tooltip. */
export interface TooltipCommands {
  /** The truncated cell or header text under `target`, or null. */
  tooltipTarget(target: EventTarget | null): HTMLElement | null;
  /** Shows the tooltip for `cell`. */
  showTooltip(cell: HTMLElement, source: TooltipSource): void;
  /** Hides the tooltip at once. */
  hideTooltip(): void;
  /** Hides the tooltip when one is open or pending. */
  hideIfOpen(): void;
}
