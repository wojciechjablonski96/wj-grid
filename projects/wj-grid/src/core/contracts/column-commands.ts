import type { Signal } from '@angular/core';
import type { HeaderPlan } from '../logic/column-groups';
import type { MoveTarget } from '../logic/column-order';
import type { PinLayout } from '../logic/pin-layout';
import type { WjGridResolvedColumn } from '../logic/resolve-column';
import type { WjGridColumn, WjGridPin } from '../model/wj-grid-column';

/**
 * The width shown while a column is dragged (`inMode` false) or in resize mode (`inMode` true),
 * in rem. Never written to `widths` before the gesture ends.
 */
export interface WidthDraft {
  readonly columnId: string;
  readonly width: number;
  readonly inMode: boolean;
}

/** Move mode: the column, and where it is shown until the mode ends. */
export interface MovePreview {
  readonly columnId: string;
  readonly target: MoveTarget | null;
}

/** What the features read of the columns: the five models, the columns as shown, their widths. */
export interface ColumnReads<T> {
  /** The declared columns. */
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly order: Signal<readonly string[]>;
  readonly visibility: Signal<Readonly<Record<string, boolean>>>;
  readonly pinning: Signal<Readonly<Record<string, WjGridPin>>>;
  readonly widths: Signal<Readonly<Record<string, number>>>;
  readonly openColumnGroups: Signal<Readonly<Record<string, boolean>>>;
  /** The groups that collapse applies to, with their open state (#264). */
  readonly collapsibleGroups: Signal<ReadonlyMap<string, boolean>>;
  readonly draft: Signal<WidthDraft | null>;
  readonly preview: Signal<MovePreview | null>;
  /** The grid's width in rem; unbounded until measured. */
  readonly widthRem: Signal<number>;
  /** The width the columns share, in rem; unbounded until measured. */
  readonly contentWidthRem: Signal<number>;
  /** The width of each shown column, in rem, by position. */
  readonly solvedWidths: Signal<readonly number[]>;
  /** The column that never hides. */
  readonly alwaysShown: Signal<string | undefined>;
  readonly chooserAvailable: Signal<boolean>;
  /** Every declared and unknown id, in the saved order. */
  readonly effectiveIds: Signal<readonly string[]>;
  /** The order shown, with the pending move applied. */
  readonly displayOrder: Signal<readonly string[]>;
  /** The side each declared column is pinned to. */
  readonly chosenSides: Signal<ReadonlyMap<string, WjGridPin>>;
  /** The shown columns, by position. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly sortableIds: Signal<ReadonlySet<string>>;
  readonly pinLayout: Signal<PinLayout>;
  /** The group rows over the shown columns (#264). */
  readonly headerPlan: Signal<HeaderPlan>;
  headerOf(columnId: string): string;
  /** The width a resizable column is shown at, in rem, or null. */
  resizedWidth(column: WjGridResolvedColumn<T>): number | null;
  /** The width a column takes while stuck, in rem. */
  pinnedWidth(column: WjGridResolvedColumn<T>): number;
}

/** The writes to the column models; `ColumnModel` is their only owner (ADR-0007). */
export interface ColumnCommands {
  move(order: readonly string[]): void;
  setVisible(columnId: string, visible: boolean): void;
  pin(columnId: string, pin: WjGridPin): void;
  resize(columnId: string, width: number): void;
  resetWidth(columnId: string): void;
  resetAllWidths(): void;
  setGroupOpen(groupId: string, open: boolean): void;
  /** Order `[]`, visibility `{}`, pinning `{}`, open groups `{}`. */
  resetColumns(): void;
  setDraft(draft: WidthDraft): void;
  clearDraft(): void;
  previewMove(preview: MovePreview): void;
  clearPreview(): void;
}
