import type { Injector, Signal } from '@angular/core';
import type { ActiveCell, GridPosition } from '../logic/grid-navigation';
import type { ColumnReads } from './column-commands';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `GridFocus` reads of the grid and calls on other owners (ADR-0007). */
export interface FocusPort<T> {
  readonly host: HTMLElement;
  readonly injector: Injector;
  /** What the body shows: the rows, or the slot of the state that replaces them. */
  readonly state: Signal<'error' | 'rows' | 'loading' | 'empty'>;
  /** The row keys, in display order. */
  readonly rowKeys: Signal<readonly unknown[]>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved'>;
  readonly gestures: Pick<GestureCommands, 'current' | 'tooltipSuppressed'>;
  readonly cellTooltip: Pick<TooltipCommands, 'tooltipTarget' | 'showTooltip' | 'hideIfOpen'>;
  activeAt(position: GridPosition): ActiveCell;
  cellAt(row: number, column: number): HTMLElement | null;
  ownCell(target: EventTarget | null): HTMLElement | null;
  isRtl(): boolean;
  /** Late-bound (`ViewMetrics`): the rows in one page, for PageUp and PageDown. */
  pageRows(): number;
}
