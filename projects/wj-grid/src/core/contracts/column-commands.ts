import type { Signal } from '@angular/core';
import type { HeaderPlan } from '../logic/column-groups';
import type { MoveGroups, MoveUnit, Placement } from '../logic/column-moves';
import type { MoveDirection, MoveTarget } from '../logic/column-order';
import type { PinLayout } from '../logic/pin-layout';
import type { ShowConditions } from '../logic/group-collapse';
import type { WjGridResolvedColumn } from '../angular/wj-grid-resolved-column';
import type { WidthDraft } from '../logic/width-draft';
import type { WjGridColumn } from '../angular/wj-grid-column';
import type { WjGridPin } from '../model/wj-grid-column-base';

/** A move under way: the unit, and where it is shown until the move ends (`null`: its place). */
export interface MovePreview {
  /** Whose it is: a drag does not take the look of move mode (#857, D4). */
  readonly by: 'moveMode' | 'drag';
  readonly unit: MoveUnit;
  readonly target: MoveTarget | null;
}

/** Which columns a move counts as shown: those on screen, or every declared one (the chooser). */
export type MoveAmong = 'shown' | 'declared';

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
  /** The columns that the state of the groups around them hides, each with these groups (#888). */
  readonly hidingGroups: Signal<ShowConditions>;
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
  /**
   * The arranged order (#447, D2): every declared and unknown id, in the saved order, with each
   * kept group in one run per side.
   */
  readonly effectiveIds: Signal<readonly string[]>;
  /** The order shown, with the pending move applied. */
  readonly displayOrder: Signal<readonly string[]>;
  /** The shown ids of the unit in move mode, outlined in the header; empty outside the mode. */
  readonly movingIds: Signal<ReadonlySet<string>>;
  /** The side each declared column is pinned to. */
  readonly chosenSides: Signal<ReadonlyMap<string, WjGridPin>>;
  /** The shown columns, by position. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly sortableIds: Signal<ReadonlySet<string>>;
  readonly pinLayout: Signal<PinLayout>;
  /** The group rows over the shown columns (#264). */
  readonly headerPlan: Signal<HeaderPlan>;
  /** The group chains of the declared columns and the kept groups (#447). */
  readonly moveGroups: Signal<MoveGroups>;
  headerOf(columnId: string): string;
  /** The shown ids `unit` moves, from the arranged order (#447). */
  shownIdsOf(unit: MoveUnit): ReadonlySet<string>;
  /** A declared group's header, else its id (#447). */
  groupHeaderOf(groupId: string): string;
  /**
   * The arranged order with `unit` moved to `target`; the arranged order itself without one. A
   * group's run is found among the shown columns, or the declared ones (#450).
   */
  orderWith(unit: MoveUnit | null, target: MoveTarget | null, among?: MoveAmong): readonly string[];
  /** The places a unit can go, in logical order, its own place (`target: null`) included. */
  legalPlacements(unit: MoveUnit, among?: MoveAmong): readonly Placement[];
  /** The header of the kept group that stops a unit towards `direction`, or null (#447, § 7). */
  limitGroupHeader(unit: MoveUnit, direction: MoveDirection, among?: MoveAmong): string | null;
  /** The width a resizable column is shown at, in rem, or null. */
  resizedWidth(column: WjGridResolvedColumn<T>): number | null;
  /** The width a column takes while stuck, in rem. */
  pinnedWidth(column: WjGridResolvedColumn<T>): number;
}

/** The writes to the column models; `ColumnModel` is their only owner (ADR-0007). */
export interface ColumnCommands {
  move(order: readonly string[]): void;
  setVisible(columnId: string, visible: boolean): void;
  /** Writes the same visibility for several columns in one update; no write for none (#450). */
  setVisibleMany(columnIds: readonly string[], visible: boolean): void;
  pin(columnId: string, pin: WjGridPin): void;
  /** Writes the same side for several columns in one `pinning` update (#449). */
  pinMany(columnIds: readonly string[], pin: WjGridPin): void;
  resize(columnId: string, width: number): void;
  /** Writes several columns' widths in one `widths` update (#448, D6). */
  resizeMany(widths: Readonly<Record<string, number>>): void;
  resetWidth(columnId: string): void;
  /** Removes several columns' entries in one write; no write when none is present. */
  resetWidths(columnIds: readonly string[]): void;
  resetAllWidths(): void;
  setGroupOpen(groupId: string, open: boolean): void;
  /** As `setGroupOpen` for several groups, in one write. */
  setGroupsOpen(states: ReadonlyMap<string, boolean>): void;
  /** Order `[]`, visibility `{}`, pinning `{}`, open groups `{}`. */
  resetColumns(): void;
  setDraft(draft: WidthDraft): void;
  clearDraft(): void;
  previewMove(preview: MovePreview): void;
  clearPreview(): void;
}
