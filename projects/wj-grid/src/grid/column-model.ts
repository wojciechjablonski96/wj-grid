import { isControlColumn } from '../core/logic/control-columns';
import { Signal, WritableSignal, computed, signal } from '@angular/core';
import type {
  ColumnCommands,
  ColumnReads,
  MoveAmong,
  MovePreview,
} from '../core/contracts/column-commands';
import { WidthDraft, draftedWidth } from '../core/logic/width-draft';
import { canHide } from '../core/logic/can-hide';
import { ownValue } from '../core/logic/own-value';
import type { MoveUnit, Placement } from '../core/logic/column-moves';
import type { MoveDirection, MoveTarget } from '../core/logic/column-order';
import {
  HeaderPlan,
  NO_HEADER_PLAN,
  PlannedGroup,
  headerPlan,
  sameHeaderPlan,
} from '../core/logic/column-groups';
import {
  PinLayout,
  chosenSides,
  pinSideOrder,
  pinLayout,
  samePinLayout,
} from '../core/logic/pin-layout';
import { clampWidth, usableWidth } from '../core/logic/resize-width';
import { columnWidths, sameWidths, sizingOf } from '../core/logic/column-widths';
import {
  HiddenReason,
  hiddenReasons,
  sameColumns,
  sameReasons,
  searchedColumns,
  shownColumns,
} from '../core/logic/shown-columns';
import {
  collapseStates,
  firstById,
  hidingGroups,
  sameStates,
  showConditions,
} from '../core/logic/group-collapse';
import { DEFAULT_MIN_WIDTH, resolveColumn } from '../core/logic/resolve-column';
import { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import { ColumnArrangement } from './column-arrangement';
import { ColumnLayout, ColumnSize, sameLayout } from './column-layout';

/** The inputs and measures {@link ColumnModel} reads. */
export interface ColumnModelInputs<T> {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]>;
  readonly reorderColumns: Signal<boolean>;
  readonly pinColumns: Signal<boolean>;
  /** The host's border-box width in px; 0 until measured. */
  readonly hostWidth: Signal<number>;
  /** The host's content-box width in px, which the columns share; 0 until measured. */
  readonly contentWidth: Signal<number>;
  readonly rootFontSize: Signal<number>;
  readonly intl: WjGridIntl;
  /** The width of a `rowNumber` column that has none of its own, in rem (#883, D4). */
  readonly rowNumberWidth: Signal<number>;
}

/**
 * The five two-way models {@link ColumnModel} owns: only it writes them, and `GridState` when the
 * app restores a state (#266).
 */
export interface ColumnModels {
  readonly order: WritableSignal<readonly string[]>;
  readonly visibility: WritableSignal<Readonly<Record<string, boolean>>>;
  readonly pinning: WritableSignal<Readonly<Record<string, WjGridPin>>>;
  readonly widths: WritableSignal<Readonly<Record<string, number>>>;
  readonly openColumnGroups: WritableSignal<Readonly<Record<string, boolean>>>;
  /** Called after each write, for `stateChange` (#266). */
  readonly written?: () => void;
}

/**
 * The columns as the grid shows them: which are shown, in what order, on which side, at what
 * width. It owns the `order`, `visibility`, `pinning`, `widths` and `openColumnGroups` models,
 * and changes them only through its commands. It also holds two values that are not the
 * consumer's data: the width draft of a resize and the move preview of move mode, which the
 * features write through commands so the model never reads a feature (ADR-0007). The order of
 * the columns and the move preview live in {@link ColumnArrangement}, which it forwards.
 */
export class ColumnModel<T> implements ColumnReads<T>, ColumnCommands {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly order: Signal<readonly string[]>;
  readonly visibility: Signal<Readonly<Record<string, boolean>>>;
  readonly pinning: Signal<Readonly<Record<string, WjGridPin>>>;
  readonly widths: Signal<Readonly<Record<string, number>>>;
  readonly openColumnGroups: Signal<Readonly<Record<string, boolean>>>;

  private readonly draftState = signal<WidthDraft | null>(null);

  /** The order part (#447, § 5); reads the inputs lazily, so it is built before them. */
  private readonly arrangement = new ColumnArrangement({
    columns: computed(() => this.columns()),
    groups: computed(() => this.declaredGroups()),
    order: computed(() => this.order()),
    sides: computed(() => this.chosenSides()),
    shownIds: computed(
      () =>
        new Set(
          this.columns()
            .map((column) => column.id)
            .filter((id) => !this.hidden().has(id)),
        ),
    ),
  });

  /** The width shown during a resize, or null. */
  readonly draft = this.draftState.asReadonly();

  /** The column in move mode and where it is shown, or null. */
  readonly preview = this.arrangement.preview;

  /** The grid's width in rem; unbounded until measured, so the first paint hides nothing. */
  readonly widthRem = computed(() => {
    const width = this.inputs.hostWidth();
    return width > 0 ? width / this.inputs.rootFontSize() : Infinity;
  });

  /**
   * The width the columns share, in rem: the host's, less its scrollbar. Unbounded until
   * measured, when the browser's flex sizes the columns.
   */
  readonly contentWidthRem = computed(() => {
    const width = this.inputs.contentWidth();
    return width > 0 ? width / this.inputs.rootFontSize() : Infinity;
  });

  /** The column that never hides: the row header, else the first declared one that has data. */
  readonly alwaysShown = computed(() => {
    const columns = this.columns();
    const named = columns.find((column) => column.rowHeader);
    return (named ?? columns.find((column) => !isControlColumn(column)) ?? columns[0])?.id;
  });

  /** The column chooser has something to offer: a column the user can hide, or moves. */
  readonly chooserAvailable = computed(
    () =>
      this.inputs.reorderColumns() ||
      this.columns().some((column) => canHide(column, this.alwaysShown())),
  );

  /** The declared groups by id; of repeated ids the first wins. */
  readonly declaredGroups = computed(() => firstById(this.inputs.columnGroups()));

  /** When each declared column is shown, by the state of the groups around it (#888, D8). */
  private readonly showConditions = computed(() =>
    showConditions(this.columns(), this.declaredGroups()),
  );

  /**
   * The groups that collapse applies to, with their open state (#264, Terms): the user's
   * `openColumnGroups`, else the group's `openByDefault`, else closed. By value, so a toggle
   * that changes no state stops here.
   */
  readonly collapsibleGroups = computed(
    () => {
      const groups = this.declaredGroups();
      const open = this.openColumnGroups();
      return collapseStates(
        this.columns(),
        this.alwaysShown(),
        this.visibility(),
        this.showConditions(),
        (id) => ownValue(open, id) ?? groups.get(id)?.openByDefault ?? false,
      );
    },
    { equal: sameStates },
  );

  readonly hidingGroups = computed(() =>
    hidingGroups(this.showConditions(), this.alwaysShown(), this.collapsibleGroups()),
  );

  /**
   * The hidden columns and why, by value: a resize that crosses no `hideBelow` stops here and
   * nothing downstream runs again.
   */
  private readonly hidden = computed(
    () =>
      hiddenReasons(
        this.columns(),
        this.alwaysShown(),
        this.visibility(),
        this.widthRem(),
        this.hidingGroups(),
      ),
    { equal: sameReasons },
  );

  /** The columns the quick filter reads, by value, whatever the grid's width (#274, D3). */
  readonly searched = computed(
    () => searchedColumns(this.columns(), this.alwaysShown(), this.visibility()),
    { equal: sameColumns },
  );

  /** The arranged order: every declared and unknown id, kept groups in one run (#447, D2). */
  readonly effectiveIds = this.arrangement.effectiveIds;

  /** The shown ids of the unit in move mode, outlined in the header; empty without one. */
  readonly movingIds = this.arrangement.movingIds;

  /** The group chains of the declared columns and the kept groups (#447). */
  readonly moveGroups = this.arrangement.moveGroups;

  /** The order shown: the effective one, with the pending move of move mode or of a drag. */
  readonly displayOrder = this.arrangement.displayOrder;

  /**
   * The side each declared column is pinned to. It does not read the width, so a
   * resize does not regroup.
   */
  readonly chosenSides = computed(() =>
    chosenSides(this.columns(), this.pinning(), this.inputs.pinColumns()),
  );

  /** The columns shown at the grid's current width, in display order, grouped by side. */
  private readonly shownColumns = computed(() => this.withoutHidden(this.hidden()));

  /** Every declared column, the hidden ones too, resolved for the current language. */
  readonly allResolved = computed(() => this.resolveAll(this.columns()));

  /** The shown columns, resolved for the current language. */
  readonly resolved = computed(() => this.resolveAll(this.shownColumns()));

  /** The columns that hold data, of those a card has room for. */
  readonly cardColumns = computed(() =>
    this.columnsOfCards().filter((column) => !isControlColumn(column.source)),
  );

  /** Cards have a checkbox: there is a selector column the user did not hide (#275, D7). */
  readonly cardsHaveSelector = computed(() =>
    this.columnsOfCards().some((column) => column.source.rowSelector),
  );

  /** Cards have a handle: there is a column of handles the user did not hide (#289, D4). */
  readonly cardsHaveHandle = computed(() =>
    this.columnsOfCards().some((column) => column.source.rowHandle),
  );

  /** The column whose number is on each card: one the user did not hide (#883, D5). */
  readonly numberOfCards = computed(() =>
    this.columnsOfCards().find((column) => column.source.rowNumber),
  );

  /** The text that names a row: its row header's, `''` without one. */
  readonly rowName = computed(() => {
    const named = this.columnsOfCards().find((column) => column.rowHeader);
    return (row: T): string => named?.text(row) ?? '';
  });

  /**
   * The columns of a card (#328, D5): the shown ones and those only `hideBelow` hides, since a
   * card has room for them. It does not read the width, so a resize does not resolve them again.
   */
  private readonly columnsOfCards = computed(() =>
    this.resolveAll(
      this.withoutHidden(
        hiddenReasons(
          this.columns(),
          this.alwaysShown(),
          this.visibility(),
          Infinity,
          this.hidingGroups(),
        ),
      ),
    ),
  );

  /** The declared groups as the header plan needs them. */
  private readonly groupsById = computed(
    () =>
      new Map<string, PlannedGroup>(
        [...this.declaredGroups()].map(([id, group]) => [
          id,
          { header: group.header, parent: group.parent },
        ]),
      ),
  );

  /**
   * The group rows over the shown columns (#264, § 3), by value, so a change that moves no
   * group cell stops here. The leaf row alone until the first measure, so the group rows appear
   * with the solved widths (§ 4).
   */
  readonly headerPlan = computed<HeaderPlan>(
    () => {
      const groups = this.groupsById();
      if (groups.size === 0 || !Number.isFinite(this.contentWidthRem())) {
        return NO_HEADER_PLAN;
      }
      const sides = this.chosenSides();
      return headerPlan({
        columns: this.shownColumns().map((column) => ({
          id: column.id,
          columnGroup: column.columnGroup,
          side: sides.get(column.id) ?? 'none',
        })),
        groups,
        expanded: this.collapsibleGroups(),
      });
    },
    { equal: sameHeaderPlan },
  );

  /** The ids of the sortable columns, shown or hidden. */
  readonly sortableIds = computed(
    () =>
      new Set(
        this.columns()
          .filter((column) => column.sortable)
          .map((column) => column.id),
      ),
  );

  /** A column sorts: the header is tall enough for a finger; hidden columns count too. */
  readonly anySortable = computed(() => this.sortableIds().size > 0);

  /** A column resizes: the header is tall enough for a finger too; hidden ones count. */
  readonly anyResizable = computed(() => this.columns().some((column) => column.resizable));

  /**
   * The size and place of each shown column. The cells read it instead of the resolved column,
   * and nothing upstream reads it, so a width change neither resolves nor sorts again.
   */
  readonly layout = computed(
    () => {
      const pins = this.pinLayout();
      const widths = Number.isFinite(this.contentWidthRem()) ? this.solvedWidths() : null;
      return new Map<string, ColumnLayout>(
        this.resolved().map((column, index) => [
          column.id,
          this.layoutOf(column, pins, widths?.[index] ?? null),
        ]),
      );
    },
    { equal: sameLayout },
  );

  /**
   * Where each shown column sticks at the grid's current width: its side, its
   * inset and the inner edges, by value, so a resize that moves nothing stuck stops here.
   */
  readonly pinLayout = computed(
    () =>
      pinLayout(
        this.resolved().map((column) => ({ id: column.id, width: this.pinnedWidth(column) })),
        this.chosenSides(),
        this.widthRem(),
      ),
    { equal: samePinLayout },
  );

  /**
   * The width of each shown column, in rem, by position (#264, D1): the free space shared by the
   * solver, a resized or stuck column fixed at its width. By value, so a resize that changes no
   * width stops here.
   */
  readonly solvedWidths = computed(
    () => {
      const pins = this.pinLayout();
      const sizings = this.resolved().map((column) =>
        sizingOf(column, this.fixedWidth(column, pins.side.has(column.id))),
      );
      return columnWidths(sizings, this.contentWidthRem());
    },
    { equal: sameWidths },
  );

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  readonly tableMinWidth = computed(() =>
    this.resolved().reduce((sum, column) => sum + this.pinnedWidth(column), 0),
  );

  constructor(
    private readonly inputs: ColumnModelInputs<T>,
    private readonly models: ColumnModels,
  ) {
    this.columns = inputs.columns;
    this.order = models.order.asReadonly();
    this.visibility = models.visibility.asReadonly();
    this.pinning = models.pinning.asReadonly();
    this.widths = models.widths.asReadonly();
    this.openColumnGroups = models.openColumnGroups.asReadonly();
  }

  /** A declared column's header, else its id (an unknown id of a sort key, say). */
  headerOf(columnId: string): string {
    return this.columns().find((column) => column.id === columnId)?.header ?? columnId;
  }

  /** The shown ids `unit` moves, from the arranged order (#447). */
  shownIdsOf(unit: MoveUnit): ReadonlySet<string> {
    return this.arrangement.shownIdsOf(unit);
  }

  /** A declared group's header, else its id (#447). */
  groupHeaderOf(groupId: string): string {
    return this.arrangement.groupHeaderOf(groupId);
  }

  /**
   * The width a resizable column is shown at, in rem: its draft, else its usable `widths` entry
   * clamped to its bounds; null when neither applies.
   */
  resizedWidth(column: WjGridResolvedColumn<T>): number | null {
    if (!column.source.resizable) {
      return null;
    }
    const drafted = draftedWidth(this.draft(), column.id);
    if (drafted !== null) {
      return drafted;
    }
    const widths = this.widths();
    const entry: unknown = Object.hasOwn(widths, column.id) ? widths[column.id] : undefined;
    return usableWidth(entry) ? clampWidth(entry, column.bounds) : null;
  }

  /**
   * The width a column takes while stuck, and its share of the table's minimum width, in rem:
   * its resized width, else its `width`, else its `minWidth`, else the default.
   */
  pinnedWidth(column: WjGridResolvedColumn<T>): number {
    return (
      this.givenWidth(column) ?? column.source.width ?? column.source.minWidth ?? DEFAULT_MIN_WIDTH
    );
  }

  /** The width that is not the column's own: the user's, or that of the numbers of the rows. */
  private givenWidth(column: WjGridResolvedColumn<T>): number | null {
    const { rowNumber, width } = column.source;
    return rowNumber && width === undefined
      ? this.inputs.rowNumberWidth()
      : this.resizedWidth(column);
  }

  /** The declared columns that are not `hidden`, in display order, grouped by side. */
  private withoutHidden(hidden: ReadonlyMap<string, HiddenReason>): readonly WjGridColumn<T>[] {
    return shownColumns(
      this.columns(),
      pinSideOrder(this.displayOrder(), this.chosenSides()),
      hidden,
    );
  }

  private resolveAll(columns: readonly WjGridColumn<T>[]): WjGridResolvedColumn<T>[] {
    const { locale, texts } = this.inputs.intl;
    return columns.map((column) => resolveColumn(column, locale(), texts()));
  }

  /** The size of `column`, solved or by the browser (`solved` null), and where it sticks. */
  private layoutOf(
    column: WjGridResolvedColumn<T>,
    pins: PinLayout,
    solved: number | null,
  ): ColumnLayout {
    const pin = pins.side.get(column.id) ?? null;
    const inset = pins.offset.get(column.id) ?? null;
    return {
      ...this.sizeOf(column, solved ?? this.fixedWidth(column, pin !== null)),
      pin,
      pinEdge: pins.edges.has(column.id),
      insetStart: pin === 'start' ? inset : null,
      insetEnd: pin === 'end' ? inset : null,
    };
  }

  /**
   * The width `column` is fixed at, in rem: its pinned width when stuck, so the sticky insets
   * are sums in rem, else the one it is given; null when neither.
   */
  private fixedWidth(column: WjGridResolvedColumn<T>, isStuck: boolean): number | null {
    return isStuck ? this.pinnedWidth(column) : this.givenWidth(column);
  }

  /** The CSS sizing of `column`: fixed at `width`, else its own (`width` null). */
  private sizeOf(column: WjGridResolvedColumn<T>, width: number | null): ColumnSize {
    if (width === null) {
      return { flex: column.flex, minWidth: column.minWidth, maxWidth: column.maxWidth };
    }
    return { flex: `0 0 ${width}rem`, minWidth: null, maxWidth: null };
  }

  // ----- Commands -----

  /** Writes a new display order. */
  move(order: readonly string[]): void {
    this.models.order.set(order);
    this.models.written?.();
  }

  /** Writes the user's choice for one column; the caller checks that it may hide and changes. */
  setVisible(columnId: string, visible: boolean): void {
    this.setVisibleMany([columnId], visible);
  }

  /** Writes the same visibility for several columns in one update; none writes nothing (#450). */
  setVisibleMany(columnIds: readonly string[], visible: boolean): void {
    if (columnIds.length === 0) {
      return;
    }
    const entries = Object.fromEntries(columnIds.map((id) => [id, visible]));
    this.models.visibility.update((visibility) => ({ ...visibility, ...entries }));
    this.models.written?.();
  }

  /** Writes the user's side for one column; the caller checks that it changes. */
  pin(columnId: string, pin: WjGridPin): void {
    this.pinMany([columnId], pin);
  }

  /** Writes the user's side for several columns in one write; the caller checks that it changes. */
  pinMany(columnIds: readonly string[], pin: WjGridPin): void {
    const entries = Object.fromEntries(columnIds.map((id) => [id, pin]));
    this.models.pinning.update((pinning) => ({ ...pinning, ...entries }));
    this.models.written?.();
  }

  /** Writes one column's width, in rem. */
  resize(columnId: string, width: number): void {
    this.resizeMany({ [columnId]: width });
  }

  /** Writes several columns' widths, in rem, in one write. */
  resizeMany(widths: Readonly<Record<string, number>>): void {
    this.models.widths.update((current) => ({ ...current, ...widths }));
    this.models.written?.();
  }

  /** Removes a column's entry, so it goes back to its declared sizing; no write without one. */
  resetWidth(columnId: string): void {
    this.resetWidths([columnId]);
  }

  /** Removes the entries of these columns in one write; no write when none has one. */
  resetWidths(columnIds: readonly string[]): void {
    const widths = this.widths();
    if (columnIds.some((id) => Object.hasOwn(widths, id))) {
      const rest = { ...widths };
      for (const id of columnIds) {
        delete rest[id];
      }
      this.models.widths.set(rest);
      this.models.written?.();
    }
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write;
   * entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    this.resetWidths(
      this.columns()
        .filter((column) => column.resizable)
        .map((column) => column.id),
    );
  }

  /** Writes the user's open state for one group; the caller checks that collapse applies. */
  setGroupOpen(groupId: string, open: boolean): void {
    this.setGroupsOpen(new Map([[groupId, open]]));
  }

  setGroupsOpen(states: ReadonlyMap<string, boolean>): void {
    this.models.openColumnGroups.update((groups) => ({ ...groups, ...Object.fromEntries(states) }));
    this.models.written?.();
  }

  /**
   * Back to the declared order, visibility, sides and group states (D4): each model written only
   * if it has entries.
   */
  resetColumns(): void {
    if (this.order().length > 0) {
      this.models.order.set([]);
      this.models.written?.();
    }
    if (Object.keys(this.visibility()).length > 0) {
      this.models.visibility.set({});
      this.models.written?.();
    }
    if (Object.keys(this.pinning()).length > 0) {
      this.models.pinning.set({});
      this.models.written?.();
    }
    if (Object.keys(this.openColumnGroups()).length > 0) {
      this.models.openColumnGroups.set({});
      this.models.written?.();
    }
  }

  setDraft(draft: WidthDraft): void {
    this.draftState.set(draft);
  }

  clearDraft(): void {
    this.draftState.set(null);
  }

  previewMove(preview: MovePreview): void {
    this.arrangement.previewMove(preview);
  }

  clearPreview(): void {
    this.arrangement.clearPreview();
  }

  orderWith(
    unit: MoveUnit | null,
    target: MoveTarget | null,
    among?: MoveAmong,
  ): readonly string[] {
    return this.arrangement.orderWith(unit, target, among);
  }

  legalPlacements(unit: MoveUnit, among?: MoveAmong): readonly Placement[] {
    return this.arrangement.legalPlacements(unit, among);
  }

  limitGroupHeader(unit: MoveUnit, direction: MoveDirection, among?: MoveAmong): string | null {
    return this.arrangement.limitGroupHeader(unit, direction, among);
  }
}
