import { Signal, WritableSignal, computed, signal } from '@angular/core';
import { canHide } from '../core/logic/can-hide';
import { MoveTarget, effectiveOrder, move } from '../core/logic/column-order';
import { chosenSides, pinGroups, pinLayout, samePinLayout } from '../core/logic/pin-layout';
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

/** The CSS sizing of a shown column, as its header and body cells bind it. */
export interface ColumnLayout {
  readonly flex: string;
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
}

/**
 * The width shown while a column is dragged (`inMode` false) or in resize mode (`inMode` true),
 * in rem (#261, § 4.1). Never written to `widths` before the gesture ends.
 */
export interface WidthDraft {
  readonly columnId: string;
  readonly width: number;
  readonly inMode: boolean;
}

/** Move mode: the column, and where it is shown until the mode ends (#262, D8). */
export interface MovePreview {
  readonly columnId: string;
  readonly target: MoveTarget | null;
}

/** Two layouts by value, so a write that changes no shown width leaves the cells alone. */
function sameLayout(a: Map<string, ColumnLayout>, b: Map<string, ColumnLayout>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || x.flex !== y.flex || x.minWidth !== y.minWidth || x.maxWidth !== y.maxWidth) {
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
export class ColumnModel<T> {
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
    return (columns.find((c) => c.rowHeader) ?? columns[0])?.id;
  });

  /** The column chooser has something to offer: a column the user can hide, or moves (D10). */
  readonly chooserAvailable = computed(
    () =>
      this.inputs.reorderColumns() || this.columns().some((c) => canHide(c, this.alwaysShown())),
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
      .filter(
        (c) =>
          c.id !== keep &&
          (width < (c.hideBelow ?? 0) ||
            (c.hideable && (visibility[c.id] ?? c.visible ?? true) === false)),
      )
      .map((c) => c.id)
      .join(HIDDEN_SEPARATOR);
  });

  /** The ids of every declared column and every unknown id of `order`, in their saved order. */
  readonly effectiveIds = computed(() =>
    effectiveOrder(
      this.columns().map((c) => c.id),
      this.order(),
    ),
  );

  /** The column in move mode, outlined in the header; null outside the mode. */
  readonly movingId = computed(() => this.preview()?.columnId ?? null);

  /** The order shown: the effective one, with the pending move of move mode applied (D8). */
  readonly displayOrder = computed(() => {
    const preview = this.preview();
    const ids = this.effectiveIds();
    return preview?.target
      ? move(ids, preview.columnId, preview.target.anchorId, preview.target.side)
      : ids;
  });

  /**
   * The side each declared column is pinned to (#263, D1, D2). It does not read the width, so a
   * resize does not regroup.
   */
  readonly chosenSides = computed(() =>
    chosenSides(this.columns(), this.pinning(), this.inputs.pinColumns()),
  );

  /** The columns shown at the grid's current width, in display order, grouped by side (D3). */
  private readonly shownColumns = computed(() => {
    const ids = this.hiddenIds();
    const hidden = new Set(ids ? ids.split(HIDDEN_SEPARATOR) : []);
    const byId = new Map(this.columns().map((c) => [c.id, c]));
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
          .filter((c) => c.sortable)
          .map((c) => c.id),
      ),
  );

  /** A column sorts: the header is tall enough for a finger (#260 D7); hidden columns count too. */
  readonly anySortable = computed(() => this.sortableIds().size > 0);

  /** A column resizes: the header is tall enough for a finger too (#261, § 6); hidden ones count. */
  readonly anyResizable = computed(() => this.columns().some((c) => c.resizable));

  /**
   * The CSS sizing of each shown column: its own, or fixed at its draft or `widths` entry. The
   * cells read it instead of the resolved column, and nothing upstream reads it, so a width
   * change neither resolves nor sorts again (Goal 3).
   */
  readonly layout = computed(
    () => {
      const stuck = this.pinLayout().side;
      return new Map<string, ColumnLayout>(
        this.resolved().map((column) => {
          // A stuck column is fixed, so the sticky insets are sums in rem (#263, D4).
          const width = stuck.has(column.id) ? this.pinnedWidth(column) : this.resizedWidth(column);
          return [
            column.id,
            width === null
              ? { flex: column.flex, minWidth: column.minWidth, maxWidth: column.maxWidth }
              : { flex: `0 0 ${width}rem`, minWidth: null, maxWidth: null },
          ];
        }),
      );
    },
    { equal: sameLayout },
  );

  /**
   * Where each shown column sticks at the grid's current width (#263, § 4, D5): its side, its
   * inset and the inner edges, by value, so a resize that moves nothing stuck stops here.
   */
  readonly pinLayout = computed(
    () =>
      pinLayout(
        this.resolved().map((c) => ({ id: c.id, width: this.pinnedWidth(c) })),
        this.chosenSides(),
        this.widthRem(),
      ),
    { equal: samePinLayout },
  );

  /** The width below which the grid scrolls sideways, in rem: from the columns, not the content. */
  readonly tableMinWidth = computed(() =>
    this.resolved().reduce((sum, c) => sum + this.pinnedWidth(c), 0),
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
    return this.columns().find((c) => c.id === columnId)?.header ?? columnId;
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
   * its resized width, else its `width`, else its `minWidth`, else the default (#263, D4).
   */
  pinnedWidth(column: WjGridResolvedColumn<T>): number {
    return (
      this.resizedWidth(column) ??
      column.source.width ??
      column.source.minWidth ??
      DEFAULT_MIN_WIDTH
    );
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
   * Removes the entries of every declared resizable column, hidden ones included, in one write
   * (#265, D12); entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    const ids = this.columns()
      .filter((c) => c.resizable)
      .map((c) => c.id);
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
