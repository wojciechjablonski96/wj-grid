import type { Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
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
  readonly columnModel: Pick<
    ColumnReads<T>,
    | 'resolved'
    | 'solvedWidths'
    | 'chosenSides'
    | 'pinLayout'
    | 'headerPlan'
    | 'headerOf'
    | 'groupHeaderOf'
    | 'shownIdsOf'
    | 'legalPlacements'
    | 'orderWith'
  > &
    Pick<ColumnCommands, 'move' | 'previewMove' | 'clearPreview'>;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly gate: { swallowNext(): void };
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  /** The place of a column as move mode announces it: its header, position and count. */
  readonly moving: { unitText(kind: UnitTextKind, unit: MoveUnit): string };
  headerCellOf(columnId: string): HTMLElement | null;
  filterCellOf(columnId: string): HTMLElement | null;
  /** Runs `run` once, after the next render. */
  afterRender(run: () => void): void;
  isRtl(): boolean;
}
