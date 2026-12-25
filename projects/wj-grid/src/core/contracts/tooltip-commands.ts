/** What opened the tooltip: a tooltip opened by focus follows its cell when the grid scrolls. */
export type TooltipSource = 'focus' | 'pointer';

/** What `CellTooltip` lets the other owners do with the cell tooltip. */
export interface TooltipCommands {
  /** The cell under `target` whose text is truncated, or the header with a description; else null. */
  tooltipTarget(target: EventTarget | null): HTMLElement | null;
  /** Shows the tooltip for `cell`. */
  showTooltip(cell: HTMLElement, source: TooltipSource): void;
  /** The tooltip of another cell than `cell` is open: the pointer rests there. */
  isOpenElsewhere(cell: HTMLElement): boolean;
  /** Hides the tooltip at once. */
  hideTooltip(): void;
  /** Hides the tooltip when one is open or pending. */
  hideIfOpen(): void;
}
