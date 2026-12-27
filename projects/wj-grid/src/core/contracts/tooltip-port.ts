import type { ElementRef, Signal } from '@angular/core';
import type { ColumnReads } from './column-commands';
import type { GestureCommands } from './gesture-commands';
import type { MenuStatus } from './menu-status';

/** What a header's tooltip says, from the model (#451, D6). */
export interface TooltipText {
  /** The full header text. */
  readonly header: string;
  /** The header's description, or null. */
  readonly description: string | null;
  /** The column's filter in words, when it has one (#273, D4). */
  readonly filter?: string | null;
  /** The header shows a short text in place of its own (#296, D1). */
  readonly isShortened?: boolean;
}

/** What `CellTooltip` reads of the grid (ADR-0007). */
export interface TooltipPort<T> {
  readonly host: HTMLElement;
  /** The tooltip element, a popover in the grid's template. */
  readonly tooltip: Signal<ElementRef<HTMLElement>>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly gestures: Pick<GestureCommands, 'tooltipSuppressed'>;
  /** Late-bound: the header menu is built after the tooltip. */
  readonly menuStatus: Pick<MenuStatus, 'isOpen'>;
  isRtl(): boolean;
  /** The cell, group cell or filter cell of this grid that contains `target`. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  /** Late-bound: what a header or group cell's tooltip says; null for a data cell. */
  headerText(cell: HTMLElement): TooltipText | null;
}
