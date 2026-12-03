import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../i18n/wj-grid-intl';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { ColumnCommands, ColumnReads } from './column-commands';
import type { MoveUnit } from '../logic/column-moves';
import type { GestureCommands } from './gesture-commands';
import type { UnitTextKind } from './move-mode-port';
import type { TooltipCommands } from './tooltip-commands';

/** What `ColumnDrag` reads of the grid and calls on other owners (ADR-0007). */
export interface ColumnDragPort<T> {
  readonly host: HTMLElement;
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly reorderColumns: Signal<boolean>;
  readonly rootFontSize: Signal<number>;
  readonly scrollTop: Signal<number>;
  readonly viewportHeight: Signal<number>;
  readonly columnModel: Pick<
    ColumnReads<T>,
    'resolved' | 'chosenSides' | 'pinLayout' | 'legalPlacements' | 'orderWith' | 'headerPlan'
  > &
    Pick<ColumnCommands, 'move'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly gate: { swallowNext(): void };
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  /** The place of a column as move mode announces it: its header, position and count. */
  readonly moving: { unitText(kind: UnitTextKind, unit: MoveUnit): string };
  headerCellOf(columnId: string): HTMLElement | null;
  isRtl(): boolean;
}
