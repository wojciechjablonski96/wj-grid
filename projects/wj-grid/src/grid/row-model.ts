import { Signal, computed, isSignal } from '@angular/core';
import { resolveColumn } from '../core/logic/resolve-column';
import { SortColumn, sortColumn, sortRows } from '../core/logic/sort-rows';
import { visibleRange } from '../core/logic/visible-range';
import { WjGridSortKey, effectiveKeys } from '../core/model/wj-grid-sort';
import type { WjGridIntl } from '../core/i18n/wj-grid-intl';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../core/model/wj-grid-column';

/** Joins sort keys into one string; a character no id is expected to contain. */
const KEY_SEPARATOR = '\u0000';

/** Rows rendered above and below the viewport, so a fast scroll does not show blanks. */
const OVERSCAN = 6;

/** How each sortable column sorts, by column id. */
function sortColumnsOf<T>(
  columns: readonly WjGridColumn<T>[],
  locale: string,
  texts: WjGridTexts,
  compareText: (a: string, b: string) => number,
): Map<string, SortColumn<T>> {
  const sortColumns = new Map<string, SortColumn<T>>();
  for (const column of columns) {
    if (column.sortable) {
      const resolved = resolveColumn(column, locale, texts);
      sortColumns.set(column.id, sortColumn(column, resolved.value, resolved.text, compareText));
    }
  }
  return sortColumns;
}

/** The effective keys as one string, to compare two sorts by value. */
function sortSignature(keys: readonly WjGridSortKey[]): string {
  return keys.map((key) => `${key.columnId}:${key.direction}`).join(KEY_SEPARATOR);
}

/** What {@link RowModel} reads: inputs, the sort, the columns and the measures of the host. */
export interface RowModelInputs<T> {
  readonly rows: Signal<readonly T[] | Signal<readonly T[]>>;
  /** A row's identity: its `rowId`, else the row itself. */
  readonly rowKey: (row: T) => unknown;
  readonly sort: Signal<readonly WjGridSortKey[]>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly sortableIds: Signal<ReadonlySet<string>>;
  readonly scrollTop: Signal<number>;
  readonly viewportHeight: Signal<number>;
  /** The row height in rem. */
  readonly rowHeight: Signal<number>;
  readonly rootFontSize: Signal<number>;
  readonly intl: WjGridIntl;
}

/**
 * The rows as the grid shows them: sorted by the effective keys, with their keys and the range
 * in view. It reads the `sort` model and never writes it (`GridSorting` does).
 */
export class RowModel<T> {
  /** The rows in input order. */
  private readonly source = computed(() => {
    const rows = this.inputs.rows();
    return isSignal(rows) ? rows() : rows;
  });

  /**
   * The keys that take effect, compared by value: a new but equal `sort`, or a key without effect
   * added, does not re-sort.
   */
  readonly sortKeys = computed(
    () => {
      const sortable = this.inputs.sortableIds();
      return effectiveKeys(this.inputs.sort(), (id) => sortable.has(id));
    },
    { equal: (a, b) => sortSignature(a) === sortSignature(b) },
  );

  /** One collator per locale: text columns sort as the reader's language does. */
  private readonly compareText = computed(
    () =>
      new Intl.Collator(this.inputs.intl.locale(), { numeric: true, sensitivity: 'base' }).compare,
  );

  /**
   * How every sortable column sorts, hidden ones included; never read from `resolved`, so a
   * resize across a `hideBelow` does not re-sort.
   */
  private readonly sortColumns = computed(() =>
    sortColumnsOf(
      this.inputs.columns(),
      this.inputs.intl.locale(),
      this.inputs.intl.texts(),
      this.compareText(),
    ),
  );

  /** The rows in displayed order: sorted by the effective keys, else the input itself. */
  readonly items = computed(() => {
    const rows = this.source();
    const keys = this.sortKeys();
    if (keys.length === 0) {
      return rows;
    }
    const columns = this.sortColumns();
    return sortRows(
      rows,
      keys.map((key) => ({ column: columns.get(key.columnId)!, direction: key.direction })),
    );
  });

  /** The key of each displayed row, in displayed order. */
  readonly keys = computed(() => this.items().map((row) => this.inputs.rowKey(row)));

  /** The sort as the header shows it: each sorted column's direction and position (1-based). */
  readonly sortState = computed(
    () =>
      new Map(
        this.sortKeys().map((key, index) => [
          key.columnId,
          { direction: key.direction, position: index + 1 },
        ]),
      ),
  );

  /** The secondary sort keys, for their descriptions; `idPrefix` is the grid's id. */
  readonly secondaryKeys = computed(() => {
    const texts = this.inputs.intl.texts();
    return this.sortKeys()
      .slice(1)
      .map((key, index) => ({
        id: `${this.idPrefix}-sort-${key.columnId}`,
        text: texts.sortKey(
          index + 2,
          key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
        ),
      }));
  });

  // Equal by value, so a scroll that does not change the rows leaves the rendered cells alone.
  readonly range = computed(
    () =>
      visibleRange(
        this.inputs.scrollTop(),
        this.inputs.viewportHeight(),
        this.inputs.rowHeight() * this.inputs.rootFontSize(),
        this.items().length,
        OVERSCAN,
      ),
    { equal: (a, b) => a.first === b.first && a.end === b.end },
  );

  constructor(
    private readonly inputs: RowModelInputs<T>,
    private readonly idPrefix: string,
  ) {}
}
