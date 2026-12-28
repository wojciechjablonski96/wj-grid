import type { ElementRef, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { ColumnReads } from './column-commands';
import type { FocusCommands } from './focus-commands';
import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What `HeaderMenuState` reads of the grid and calls on other owners (ADR-0007). */
export interface HeaderMenuPort<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  /** The open menu's popover, once rendered. */
  readonly menuElement: Signal<ElementRef | undefined>;
  readonly columnModel: Pick<ColumnReads<T>, 'resolved' | 'headerOf' | 'headerPlan'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  readonly focus: Pick<FocusCommands, 'active' | 'activate' | 'activateGroup' | 'reclaim'>;
  /** The column chooser or the filter dialog is open: no menu opens over it. */
  readonly dialogOpen: Signal<boolean>;
  /** One menu is open at most. */
  closeCellMenu(): void;
  headerCellOf(columnId: string): HTMLElement | null;
  /** The group cell of `groupId` over `originColumnId`, or null when none is rendered. */
  groupCellAt(groupId: string, originColumnId: string): HTMLElement | null;
}
