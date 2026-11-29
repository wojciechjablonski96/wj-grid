import { Signal, WritableSignal, computed, signal } from '@angular/core';
import type {
  ColumnCommands,
  ColumnReads,
  MovePreview,
  WidthDraft,
} from '../core/contracts/column-commands';
import { canHide } from '../core/logic/can-hide';
import { effectiveOrder, move } from '../core/logic/column-order';
import {
  PinLayout,
  PinSide,
  chosenSides,
  pinGroups,
  pinLayout,
  samePinLayout,
} from '../core/logic/pin-layout';
import { clampWidth, usableWidth } from '../core/logic/resize-width';
import {
  DEFAULT_MIN_WIDTH,
  WjGridResolvedColumn,
  resolveColumn,
} from '../core/logic/resolve-column';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridColumn, WjGridPin } from '../core/model/wj-grid-column';

/** Joins the ids of hidden columns; a character no id is expected to contain. */
const HIDDEN_SEPARATOR = '\u0000';

/**
 * The size and place of a shown column, as its header and body cells bind it: each value is
 * bound as it is, so the template decides nothing.
 */
export interface ColumnLayout {
  /** The CSS `flex` shorthand. */
  readonly flex: string;
  /** In rem, or null for none. */
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
  /** The side the column sticks to; null when it scrolls. */
  readonly pin: PinSide | null;
  /** The inner edge of its stuck group, where the scrolling columns go under. */
  readonly pinEdge: boolean;
  /** The sticky inset from the start or the end edge, in rem; null on the other side. */
  readonly insetStart: number | null;
  readonly insetEnd: number | null;
}

/** The CSS sizing of a shown column, without where it sticks. */
type ColumnSize = Pick<ColumnLayout, 'flex' | 'minWidth' | 'maxWidth'>;

/**
 * The window is narrower than the column's `hideBelow`, or the user hid a column that can be
 * hidden.
 */
function isHidden<T>(
  column: WjGridColumn<T>,
  widthRem: number,
  visibility: Readonly<Record<string, boolean>>,
): boolean {
  const tooNarrow = widthRem < (column.hideBelow ?? 0);
  const hiddenByUser =
    column.hideable === true && (visibility[column.id] ?? column.visible ?? true) === false;
  return tooNarrow || hiddenByUser;
}

function sameColumnLayout(x: ColumnLayout, y: ColumnLayout): boolean {
  return (
    x.flex === y.flex &&
    x.minWidth === y.minWidth &&
    x.maxWidth === y.maxWidth &&
    x.pin === y.pin &&
    x.pinEdge === y.pinEdge &&
    x.insetStart === y.insetStart &&
    x.insetEnd === y.insetEnd
  );
}

/** Two layouts by value, so a write that changes no shown width or place leaves the cells alone. */
function sameLayout(a: Map<string, ColumnLayout>, b: Map<string, ColumnLayout>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || !sameColumnLayout(x, y)) {
      return false;
    }
  }
  return true;
}

/** The inputs and measures {@link ColumnModel} reads. */
export interface ColumnModelInputs<T> {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly reorderColumns: Signal<boolean>;
  readonly pinColumns: Signal<boolean>;
  /** The host's border-box width in px; 0 until measured. */
  readonly hostWidth: Signal<number>;
  readonly rootFontSize: Signal<number>;
  readonly intl: WjGridIntl;
}

/** The four two-way models {@link ColumnModel} owns: nothing else writes them. */
export interface ColumnModels {
  readonly order: WritableSignal<readonly string[]>;
  readonly visibility: WritableSignal<Readonly<Record<string, boolean>>>;
  readonly pinning: WritableSignal<Readonly<Record<string, WjGridPin>>>;
  readonly widths: WritableSignal<Readonly<Record<string, number>>>;
}

/**
 * The columns as the grid shows them: which are shown, in what order, on which side, at what
 * width. It owns the `order`, `visibility`, `pinning` and `widths` models and changes them only
 * through its commands. It also holds two values that are not the consumer's data: the width
 * draft of a resize and the move preview of move mode, which the features write through
 * commands so the model never reads a feature (ADR-0007).
 */
export class ColumnModel<T> implements ColumnReads<T>, ColumnCommands {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly order: Signal<readonly string[]>;
  readonly visibility: Signal<Readonly<Record<string, boolean>>>;
  readonly pinning: Signal<Readonly<Record<string, WjGridPin>>>;
  readonly widths: Signal<Readonly<Record<string, number>>>;

  private readonly draftState = signal<WidthDraft | null>(null);
  private readonly previewState = signal<MovePreview | null>(null);

  /** The width shown during a resize, or null. */
  readonly draft = this.draftState.asReadonly();

  /** The column in move mode and where it is shown, or null. */
  readonly preview = this.previewState.asReadonly();

  /** The grid's width in rem; unbounded until measured, so the first paint hides nothing. */
  readonly widthRem = computed(() => {
    const width = this.inputs.hostWidth();
    return width > 0 ? width / this.inputs.rootFontSize() : Infinity;
  });

  /** The column that never hides: the row header, else the first declared column. */
  readonly alwaysShown = computed(() => {
    const columns = this.columns();
    return (columns.find((column) => column.rowHeader) ?? columns[0])?.id;
  });

  /** The column chooser has something to offer: a column the user can hide, or moves. */
  readonly chooserAvailable = computed(
    () =>
      this.inputs.reorderColumns() ||
      this.columns().some((column) => canHide(column, this.alwaysShown())),
  );

  /**
   * The ids of the hidden columns, as one string: equal by value, so a resize that crosses no
   * `hideBelow` stops here and nothing downstream runs again.
   */
  private readonly hiddenIds = computed(() => {
    const width = this.widthRem();
    const keep = this.alwaysShown();
    const visibility = this.visibility();
    return this.columns()
      .filter((column) => column.id !== keep && isHidden(column, width, visibility))
      .map((column) => column.id)
      .join(HIDDEN_SEPARATOR);
  });

  /** The ids of every declared column and every unknown id of `order`, in their saved order. */
  readonly effectiveIds = computed(() =>
    effectiveOrder(
      this.columns().map((column) => column.id),
      this.order(),
    ),
  );

  /** The column in move mode, outlined in the header; null outside the mode. */
  readonly movingId = computed(() => this.preview()?.columnId ?? null);

  /** The order shown: the effective one, with the pending move of move mode applied. */
  readonly displayOrder = computed(() => {
    const preview = this.preview();
    const ids = this.effectiveIds();
    return preview?.target
      ? move(ids, preview.columnId, preview.target.anchorId, preview.target.side)
      : ids;
  });

  /**
   * The side each declared column is pinned to. It does not read the width, so a
   * resize does not regroup.
   */
  readonly chosenSides = computed(() =>
    chosenSides(this.columns(), this.pinning(), this.inputs.pinColumns()),
  );

  /** The columns shown at the grid's current width, in display order, grouped by side. */
  private readonly shownColumns = computed(() => {
    const ids = this.hiddenIds();
    const hidden = new Set(ids ? ids.split(HIDDEN_SEPARATOR) : []);
    const byId = new Map(this.columns().map((column) => [column.id, column]));
    return pinGroups(this.displayOrder(), this.chosenSides()).flatMap((id) => {
      const column = byId.get(id);
      return column && !hidden.has(id) ? [column] : [];
    });
  });

  /** The shown columns, resolved for the current language. */
  readonly resolved = computed(() =>
    this.shownColumns().map((column) =>
      resolveColumn(column, this.inputs.intl.locale(), this.inputs.intl.texts()),
    ),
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
      return new Map<string, ColumnLayout>(
        this.resolved().map((column) => [column.id, this.layoutOf(column, pins)]),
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
  }

  /** A declared column's header, else its id (an unknown id of a sort key, say). */
  headerOf(columnId: string): string {
    return this.columns().find((column) => column.id === columnId)?.header ?? columnId;
  }

  /**
   * The width a resizable column is shown at, in rem: its draft, else its usable `widths` entry
   * clamped to its bounds; null when neither applies.
   */
  resizedWidth(column: WjGridResolvedColumn<T>): number | null {
    if (!column.source.resizable) {
      return null;
    }
    const draft = this.draft();
    if (draft?.columnId === column.id) {
      return draft.width;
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
      this.resizedWidth(column) ??
      column.source.width ??
      column.source.minWidth ??
      DEFAULT_MIN_WIDTH
    );
  }

  /** The size of `column` and where it sticks in `pins`. */
  private layoutOf(column: WjGridResolvedColumn<T>, pins: PinLayout): ColumnLayout {
    const pin = pins.side.get(column.id) ?? null;
    const inset = pins.offset.get(column.id) ?? null;
    return {
      ...this.sizeOf(column, pin !== null),
      pin,
      pinEdge: pins.edges.has(column.id),
      insetStart: pin === 'start' ? inset : null,
      insetEnd: pin === 'end' ? inset : null,
    };
  }

  /**
   * The CSS sizing of `column`: its own, or fixed at its draft or `widths` entry. A stuck column
   * is always fixed, so the sticky insets are sums in rem.
   */
  private sizeOf(column: WjGridResolvedColumn<T>, stuck: boolean): ColumnSize {
    const width = stuck ? this.pinnedWidth(column) : this.resizedWidth(column);
    if (width === null) {
      return { flex: column.flex, minWidth: column.minWidth, maxWidth: column.maxWidth };
    }
    return { flex: `0 0 ${width}rem`, minWidth: null, maxWidth: null };
  }

  // ----- Commands -----

  /** Writes a new display order. */
  move(order: readonly string[]): void {
    this.models.order.set(order);
  }

  /** Writes the user's choice for one column; the caller checks that it may hide and changes. */
  setVisible(columnId: string, visible: boolean): void {
    this.models.visibility.update((visibility) => ({ ...visibility, [columnId]: visible }));
  }

  /** Writes the user's side for one column; the caller checks that it changes. */
  pin(columnId: string, pin: WjGridPin): void {
    this.models.pinning.update((pinning) => ({ ...pinning, [columnId]: pin }));
  }

  /** Writes one column's width, in rem. */
  resize(columnId: string, width: number): void {
    this.models.widths.update((widths) => ({ ...widths, [columnId]: width }));
  }

  /** Removes a column's entry, so it goes back to its declared sizing; no write without one. */
  resetWidth(columnId: string): void {
    const widths = this.widths();
    if (Object.hasOwn(widths, columnId)) {
      const rest = { ...widths };
      delete rest[columnId];
      this.models.widths.set(rest);
    }
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write;
   * entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    const ids = this.columns()
      .filter((column) => column.resizable)
      .map((column) => column.id);
    const widths = this.widths();
    if (ids.some((id) => Object.hasOwn(widths, id))) {
      const rest = { ...widths };
      for (const id of ids) {
        delete rest[id];
      }
      this.models.widths.set(rest);
    }
  }

  /** Back to the declared order, visibility and sides: each model written only if it has entries. */
  resetColumns(): void {
    if (this.order().length > 0) {
      this.models.order.set([]);
    }
    if (Object.keys(this.visibility()).length > 0) {
      this.models.visibility.set({});
    }
    if (Object.keys(this.pinning()).length > 0) {
      this.models.pinning.set({});
    }
  }

  setDraft(draft: WidthDraft): void {
    this.draftState.set(draft);
  }

  clearDraft(): void {
    this.draftState.set(null);
  }

  previewMove(preview: MovePreview): void {
    this.previewState.set(preview);
  }

  clearPreview(): void {
    this.previewState.set(null);
  }
}
