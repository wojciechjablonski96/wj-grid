import type { Injector, Signal } from '@angular/core';
import type { CellFocus, GridPosition, RowKeys } from '../logic/grid-navigation';
import type { ColumnReads } from './column-commands';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `GridFocus` reads of the grid and calls on other owners (ADR-0007). */
export interface FocusPort<T> {
  readonly host: HTMLElement;
  readonly injector: Injector;
  /** What the body shows: the rows, or the slot of the state that replaces them. */
  readonly state: Signal<'error' | 'rows' | 'loading' | 'empty'>;
  /** The row keys of each section, in display order (#270). */
  readonly rowKeys: Signal<RowKeys>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved' | 'headerPlan'>;
  readonly gestures: Pick<GestureCommands, 'current' | 'tooltipSuppressed'>;
  readonly cellTooltip: Pick<TooltipCommands, 'tooltipTarget' | 'showTooltip' | 'hideIfOpen'>;
  activeAt(position: GridPosition): CellFocus;
  cellAt(row: number, column: number): HTMLElement | null;
  /** The element of a group cell: the fragment of `groupId` over `originColumnId`. */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
  /** The cell or group cell of this grid that contains `target`. */
  ownFocusTarget(target: EventTarget | null): HTMLElement | null;
  isRtl(): boolean;
  /** Late-bound (`ViewMetrics`): the logical row PageUp or PageDown lands on from `row`. */
  pageTarget(row: number, direction: 1 | -1): number;
  /** Late-bound (`ViewMetrics`): whether logical row `row` stays in view as the data scroll. */
  inStuckRow(row: number): boolean;
}
