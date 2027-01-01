import { Signal, computed, linkedSignal } from '@angular/core';
import { domIdPart } from '../core/logic/dom-id';
import { type DistinctValue, distinctValues } from '../core/logic/distinct-values';
import {
  type FilterColumn,
  effectiveFilter,
  filterRows,
  filterTest,
  withoutAndValues,
} from '../core/logic/filter-rows';
import { combinedTest, effectiveCombinedFilter } from '../core/logic/combined-filter';
import { type DataItem, appRowsOf, isAppRow, isGap } from '../core/logic/group-rows';
import type { ServerContents } from './content-queue';
import type { WjGridLazyChildren } from '../core/model/wj-grid-lazy-children';
import type { RowKeys } from '../core/logic/grid-navigation';
import { isFiltered } from '../core/logic/is-filtered';
import { resolveColumn } from '../core/logic/resolve-column';
import { type RowCounts, type RowSection, rowOf } from '../core/logic/row-sections';
import { isSameData } from '../core/logic/same-data';
import { sanitizeCombinedFilter, sanitizeFilters } from '../core/logic/sanitize-filters';
import { type OrderedRows, orderAfter } from '../core/logic/sort-changes';
import { type KeyedRows, SortColumn, keyedRows, sortColumn } from '../core/logic/sort-rows';
import { textFold } from '../core/logic/text-fold';
import { TextOrder, textOrder } from '../core/logic/text-order';
import {
  type SearchText,
  quickTest,
  searchTexts,
  shownText,
  wordsOf,
} from '../core/logic/quick-filter';
import { valueKeyOf } from '../core/logic/value-key';
import { WjGridSortKey, effectiveKeys, limitSortKeys } from '../core/model/wj-grid-sort';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridCombinedFilter } from '../core/model/wj-grid-combined-filter';
import type { WjGridColumnFilter, WjGridFilters } from '../core/model/wj-grid-filter';
import type { FilterValuesFrom } from '../core/contracts/filtering-port';
import type { RowRange } from '../core/contracts/pager-port';
import type { Pivot } from '../core/contracts/pivot-port';
import type { RemotePort } from '../core/contracts/remote-port';
import type { TreePlace } from '../core/logic/row-tree';
import { givenValues, unwrap } from './given-values';
import { RowGroups } from './row-groups';
import { TreeRows } from './tree-rows';
import type { PinnedItem, PinnedRowEntry } from './pinned-row-entry';

/** Joins sort keys into one string; a character no id is expected to contain. */
const KEY_SEPARATOR = '\u0000';

/** How each sortable column sorts, by column id. */
function sortColumnsOf<T>(
  columns: readonly WjGridColumn<T>[],
  locale: string,
  texts: WjGridTexts,
  order: TextOrder,
): Map<string, SortColumn<T>> {
  const sortColumns = new Map<string, SortColumn<T>>();
  for (const column of columns) {
    if (column.sortable) {
      const resolved = resolveColumn(column, locale, texts);
      sortColumns.set(column.id, sortColumn(column, resolved.value, resolved.text, order));
    }
  }
  return sortColumns;
}

/** Whether two counts are equal number by number. */
function sameCounts(a: RowCounts, b: RowCounts): boolean {
  return a.top === b.top && a.data === b.data && a.bottom === b.bottom;
}

/** The effective keys as one string, to compare two sorts by value. */
function sortSignature(keys: readonly WjGridSortKey[]): string {
  return keys.map((key) => `${key.columnId}:${key.direction}`).join(KEY_SEPARATOR);
}

/** What takes effect of the filters, by the ids of their columns, hidden ones included. */
function effectiveFilters<T>(
  columns: readonly WjGridColumn<T>[],
  filters: WjGridFilters,
  fold: (text: string) => string,
): (readonly [string, WjGridColumnFilter])[] {
  const effective: (readonly [string, WjGridColumnFilter])[] = [];
  for (const { id, type, filterable } of columns) {
    const isFiltered = filterable && Object.hasOwn(filters, id);
    const filter = isFiltered ? effectiveFilter(filters[id], type ?? 'text', fold) : null;
    if (filter) {
      effective.push([id, filter]);
    }
  }
  return effective;
}

/** Whether two lists of words are equal word by word. */
function sameWords(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((word, index) => word === b[index]);
}

/** Folds a text for searching. */
type Fold = (text: string) => string;

/** What {@link RowModel} reads: inputs, the sort, the filters and the columns. */
export interface RowModelInputs<T> {
  readonly rows: Signal<readonly T[] | Signal<readonly T[]>>;
  /** The rows pinned at the top, below the header (#270). */
  readonly pinnedTopRows: Signal<readonly T[] | Signal<readonly T[]>>;
  /** The rows pinned at the bottom (#270). */
  readonly pinnedBottomRows: Signal<readonly T[] | Signal<readonly T[]>>;
  /** A row's identity: its `rowId`, else the row itself. */
  readonly rowKey: (row: T) => unknown;
  readonly sort: Signal<readonly WjGridSortKey[]>;
  readonly filters: Signal<WjGridFilters>;
  /** The `combinedFilter` model (#787). */
  readonly combinedFilter: Signal<WjGridCombinedFilter | null>;
  /** The `quickFilter` model, and the columns it searches (#274). */
  readonly quickFilter: Signal<string>;
  readonly searchedColumns: Signal<readonly WjGridColumn<T>[]>;
  /** The app's own filter, run in a `computed`: a signal it reads runs it again (#274, D5). */
  readonly rowFilter: Signal<((row: T) => boolean) | undefined>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /** The groups of the rows, and those the user opened or closed (#285). */
  readonly groupBy: Signal<readonly string[]>;
  readonly openRowGroups: Signal<Readonly<Record<string, boolean>>>;
  readonly rowGroupsOpenByDefault: Signal<boolean>;
  readonly rowGroupFooters: Signal<boolean>;
  /** The parent of each row, and the rows the user opened or closed (#286). */
  readonly parentId: Signal<((row: T) => string | number | null | undefined) | undefined>;
  /** The rows of a tree that load those under them (#286, D6). */
  readonly lazyChildren: Signal<WjGridLazyChildren<T> | undefined>;
  readonly openRows: Signal<Readonly<Record<string, boolean>>>;
  readonly rowsOpenByDefault: Signal<boolean>;
  readonly sortableIds: Signal<ReadonlySet<string>>;
  readonly intl: WjGridIntl;
  /** The pivot shown in place of the rows; `null` without one (#888). */
  readonly pivot: Signal<Pivot<T> | null>;
  /** The bound pager's range of the view rows, `null` without one (#269). */
  readonly range: Signal<RowRange | null>;
  /** The server that sorts, filters and pages the rows; `null` when the grid does (#283). */
  readonly remote: Signal<Pick<
    RemotePort,
    | 'answered'
    | 'canGroup'
    | 'conditionsWithValues'
    | 'count'
    | 'groups'
    | 'hasMore'
    | 'isTree'
    | 'maxSortKeys'
    | 'tree'
  > | null>;
}

/**
 * The rows as the grid shows them: the data rows sorted by the effective keys, filtered (#272)
 * and cut to the pager's range, the pinned rows in input order, each with its key; where the data rows sit is
 * `RowLayout`'s. It reads the `sort`
 * model and never writes it (`GridSorting` does), nor `filters`. The rows of a server come sorted,
 * filtered and cut: they are shown as they are (#283).
 */
export class RowModel<T> {
  /** Every row, on each page and those that filters leave out too. */
  readonly source = computed(() => unwrap(this.inputs.rows()));

  /** How many keys may sort the rows. */
  private readonly maxRowKeys = computed(() => this.inputs.remote()?.maxSortKeys ?? Infinity);

  /** How many keys may take effect. */
  readonly maxSortKeys = computed(() =>
    // The groups of a pivot have one order (#888, D14).
    this.inputs.pivot() ? 1 : this.maxRowKeys(),
  );

  /**
   * The keys that take effect, compared by value: a new but equal `sort`, or a key without effect
   * added, does not re-sort.
   */
  readonly sortKeys = computed(
    () => {
      const pivot = this.inputs.pivot();
      if (pivot && this.inputs.remote()) {
        // A key may be of a column that the answer does not have (#889, D4).
        const key = pivot.sortKey();
        return key ? [key] : [];
      }
      const sortable = this.inputs.sortableIds();
      return this.keysThatSort((id) => sortable.has(id), this.maxSortKeys());
    },
    { equal: (a, b) => sortSignature(a) === sortSignature(b) },
  );

  /**
   * The keys that a server is asked for without a pivot: of the columns of the app, also while a
   * pivot is still shown (#889, D5).
   */
  readonly askedSortKeys = computed(() =>
    this.inputs.pivot()
      ? this.keysThatSort(
          (id) => !!this.rowGroups.resolved().get(id)?.source.sortable,
          this.maxRowKeys(),
        )
      : this.sortKeys(),
  );

  /** The keys of `sort` that take effect among the columns that a test lets sort. */
  private keysThatSort(isSortable: (id: string) => boolean, max: number): readonly WjGridSortKey[] {
    return effectiveKeys(limitSortKeys(this.inputs.sort(), max, isSortable), isSortable);
  }

  /**
   * The keys that sort the rows. In a pivot none does, and nothing that comes from the columns
   * shown may be read here: they are made from the rows (#888, D19).
   */
  private readonly rowSortKeys = computed(() => (this.inputs.pivot() ? [] : this.sortKeys()));

  /** One text order per locale: text columns sort as the reader's language does. */
  private readonly textOrder = computed(() => textOrder(this.inputs.intl.locale()));

  /**
   * How every sortable column sorts, hidden ones included; never read from `resolved`, so a
   * resize across a `hideBelow` does not re-sort.
   */
  private readonly sortColumns = computed(() =>
    sortColumnsOf(
      this.inputs.columns(),
      this.inputs.intl.locale(),
      this.inputs.intl.texts(),
      this.textOrder(),
    ),
  );

  /** Every row with the keys it sorts by, `null` without a sort. */
  private readonly keyedRows = computed(() => {
    const rows = this.source();
    const keys = this.rowSortKeys();
    if (keys.length === 0 || this.inputs.remote() !== null) {
      return null;
    }
    const columns = this.sortColumns();
    return keyedRows(
      rows,
      keys.map((key) => ({ column: columns.get(key.columnId)!, direction: key.direction })),
    );
  });

  /** The sorted order, made from the one before when few rows changed (#282, D2). */
  private readonly orderedRows = linkedSignal<KeyedRows<T> | null, OrderedRows<T> | null>({
    source: () => this.keyedRows(),
    computation: (source, previous) =>
      source === null ? null : { source, order: orderAfter(source, previous?.value ?? undefined) },
  });

  /** The rows sorted by the effective keys, else the input itself. */
  private readonly sortedRows = computed(() => {
    const ordered = this.orderedRows();
    const rows = this.source();
    return ordered === null ? rows : ordered.order.map((index) => rows[index]);
  });

  /** One text folding per locale: a text filter matches as the reader's language does. */
  readonly textFold = computed(() => textFold(this.inputs.intl.locale()));

  /** Whether a filter may have conditions and values: a server says if it reads both (#884). */
  readonly canAskBoth = computed(() => this.inputs.remote()?.conditionsWithValues ?? true);

  /** The app may bind what it read from storage: a filter of the wrong shape would throw. */
  private readonly readFilters = computed(() => {
    const filters = sanitizeFilters(this.inputs.filters());
    return this.canAskBoth() ? filters : withoutAndValues(filters);
  });

  /** What takes effect of the filters (#272, D3), by value: equal filters do not run again. */
  private readonly columnFilters = computed(
    () => effectiveFilters(this.inputs.columns(), this.readFilters(), this.textFold()),
    { equal: isSameData },
  );

  /** The filters that take effect, by column id, for the filter interface (#273). */
  readonly effectiveFilters = computed(() => new Map(this.columnFilters()));

  /** The app may bind what it read from storage: a filter of the wrong shape would throw. */
  readonly wellFormedCombinedFilter = computed(() =>
    sanitizeCombinedFilter(this.inputs.combinedFilter()),
  );

  /** What takes effect of the filter across columns, by value (#787, D5). */
  readonly effectiveCombinedFilter = computed(
    () =>
      effectiveCombinedFilter(
        this.wellFormedCombinedFilter(),
        this.inputs.columns(),
        this.textFold(),
      ),
    { equal: isSameData },
  );

  private readonly columnsById = computed(
    () => new Map(this.inputs.columns().map((column) => [column.id, column])),
  );

  /** The test of each column filter that takes effect. */
  private readonly filterTests = computed(() =>
    this.columnFilters().map(([id, filter]) => filterTest(filter, this.filterColumn(id))),
  );

  /** The test of the filter across columns, when it takes effect. */
  private readonly combinedTests = computed(() => {
    const filter = this.effectiveCombinedFilter();
    return filter ? [combinedTest(filter, (id) => this.filterColumn(id))] : [];
  });

  /**
   * The rows that pass the app's filter, then those of the columns, then the one across columns:
   * all but the quick filter.
   */
  private readonly filteredRows = computed(() => {
    const rowFilter = this.inputs.rowFilter();
    const tests = [...this.filterTests(), ...this.combinedTests()];
    return filterRows(
      this.sortedRows(),
      rowFilter ? [(row: T) => rowFilter(row), ...tests] : tests,
    );
  });

  /** The quick filter as a text: the app may bind what it read from storage. */
  readonly quickText = computed(() => {
    const text: unknown = this.inputs.quickFilter();
    return typeof text === 'string' ? text : '';
  });

  /** The words of the quick filter, by value: a space added does not filter again. */
  readonly quickWords = computed(() => wordsOf(this.quickText(), this.textFold()), {
    equal: sameWords,
  });

  /** The text of every row for the quick filter; read only while there is a word (#274, D4). */
  private readonly searchTexts = linkedSignal<Fold, ReadonlyMap<T, SearchText>>({
    source: () => this.textFold(),
    computation: (fold, previous) => {
      const { intl } = this.inputs;
      const columns = this.inputs
        .searchedColumns()
        .map((column) => resolveColumn(column, intl.locale(), intl.texts()));
      const kept = previous?.source === fold ? previous.value : undefined;
      return searchTexts(this.source(), (row) => shownText(row, columns), fold, kept);
    },
  });

  /**
   * The view rows: sorted, then filtered, so a filter that changes keeps the sorted list (#272,
   * D8); the sorted list itself without filters (#269). The quick filter is last and apart: a key
   * press runs only that (#274, D6).
   */
  readonly viewRows = computed(() => {
    if (this.inputs.remote() !== null) {
      return this.source();
    }
    const rows = this.filteredRows();
    const words = this.quickWords();
    return words.length === 0 ? rows : filterRows(rows, [quickTest(words, this.searchTexts())]);
  });

  /** Whether there are rows but the filters leave none. */
  readonly areAllFilteredOut = computed(() => {
    // A server does not say what there would be without the filters.
    const isFiltered = this.userFilters() !== null;
    const hasRows = this.inputs.remote() === null ? this.source().length > 0 : isFiltered;
    return hasRows && this.isEmpty();
  });

  /** Whether there is nothing to show; groups of a server may be there without a row (#785). */
  private readonly isEmpty = computed(() =>
    this.inputs.pivot() ? !this.hasRows() : (this.topCount() ?? this.viewRows().length) === 0,
  );

  /** Whether the rows shown are in the groups of a server (#785). */
  readonly hasServerGroups = computed(() => this.rowGroups.server.sent() !== null);

  /**
   * How many of what a server reads and pages are here when they have others in them: its outermost
   * groups (#785), or the top rows of its tree (#885). `null` when its rows are a list, and without
   * a server.
   */
  readonly topCount = computed<number | null>(() => {
    if (this.hasServerGroups()) {
      return this.rowGroups.groups().length;
    }
    return this.hasServerTree() ? this.treeRows.siblingsUnder(null).length : null;
  });

  /** Whether a server reads and pages what other rows are in: see {@link topCount}. */
  readonly hasTopEntries = computed(() => this.topCount() !== null);

  /** Whether the rows shown are the tree of a server (#885). */
  private readonly hasServerTree = computed(
    () => this.treeRows.isOn() && this.treeRows.server.sent() !== null,
  );

  /** The number of view rows, before the range applies (#269); what a server says it is (#283). */
  readonly rowCount = computed(() => {
    const loaded = this.viewRows().length;
    // A pivot without row fields has no top entries, and a server says what it counted (#889, D8).
    return this.hasTopEntries() || this.inputs.pivot()
      ? (this.inputs.remote()?.count()?.rowCount ?? loaded)
      : this.countOf(loaded);
  });

  /** How many rows, or outermost groups or rows, there are when so many of them are loaded. */
  private countOf(loaded: number): number {
    const remote = this.inputs.remote();
    // A list that ended has what it has: rows that came twice were left out of it.
    const hasAll = !!remote?.answered()?.isList && !remote.hasMore();
    const total = hasAll ? undefined : remote?.count()?.total;
    // The app may have added rows that the total is without, and the list still goes on (#739).
    const goesOn = !!remote?.answered()?.isList && remote.hasMore();
    return goesOn && total !== undefined ? Math.max(total, loaded + 1) : (total ?? loaded);
  }

  /** Whether a server has rows that are not here (#290). */
  hasMoreRows(): boolean {
    const remote = this.inputs.remote();
    const hasMore = (): boolean =>
      this.rowGroups.isPartial() ||
      this.treeRows.hasRowsToLoad() ||
      this.hasMoreTopEntries() ||
      // A server never sends the rows that a pivot counts (#889, D9).
      (!this.inputs.pivot() && this.rowCount() > this.source().length);
    return remote !== null && (remote.hasMore() || hasMore());
  }

  /** Whether other pages have groups or top rows: a server may not say how many rows are in them. */
  private hasMoreTopEntries(): boolean {
    const here = this.topCount();
    return here !== null && this.shownCount() > here;
  }

  /** The number of rows given, before the filters; a server says only what is left (#283). */
  readonly totalCount = computed(() =>
    this.inputs.remote() === null ? this.source().length : this.rowCount(),
  );

  /** Not with a server that does not group (#785, D1), nor in a tree (#286, D4). */
  readonly canGroup = computed(
    () => (this.inputs.remote()?.canGroup ?? true) && !this.treeRows.isOn(),
  );

  /** The rows in groups (#285). */
  readonly rowGroups: RowGroups<T>;

  /** The rows in a tree (#286). */
  readonly treeRows: TreeRows<T>;

  /** Whether some rows are in others: in groups or in a tree. */
  readonly hasLevels = computed(() => this.treeRows.isOn() || this.rowGroups.isGrouped());

  /** What a server gives block by block, in the groups or under the rows shown (#785, #885). */
  readonly contents = computed<ServerContents>(() =>
    this.treeRows.isOn() ? this.treeRows.contents : this.rowGroups,
  );

  /** Whether a row stands for what a server has more of among those shown. */
  readonly hasGap = computed(() => this.shownItems().some(isGap));

  /** Which of the {@link topCount} the row shown at `index` is, or is in; -1 without levels. */
  topIndexAt(index: number): number {
    return this.levels().outermostIndexAt(index);
  }

  /** What puts the rows in others; without levels its items are the view rows. */
  private readonly levels = computed<TreeRows<T> | RowGroups<T>>(() =>
    this.treeRows.isOn() ? this.treeRows : this.rowGroups,
  );

  /** The filters of the user that take effect; `null` without any. */
  private readonly userFilters = computed(() => {
    const filters = this.columnFilters();
    const combined = this.effectiveCombinedFilter();
    const words = this.quickWords();
    const isFiltered = filters.length > 0 || combined !== null || words.length > 0;
    return isFiltered ? { filters, combined, words } : null;
  });

  /** Those that the server answered with; `null` without any. The user may have set others since. */
  private readonly answeredFilters = computed(
    () => {
      const view = this.inputs.remote()?.answered();
      if (!view) {
        return null;
      }
      const { filters, combinedFilter, quickFilter } = view;
      return isFiltered(view) ? { filters, combinedFilter, quickFilter } : null;
    },
    { equal: isSameData },
  );

  /**
   * The number of rows shown on all the pages: groups count, what is in closed ones or under closed
   * rows does not. The pages of a server are of its outermost groups or rows, whatever is open
   * (#785, #885).
   */
  readonly shownCount = computed(() => {
    const topCount = this.topCount();
    if (topCount !== null) {
      return this.countOf(topCount);
    }
    // A pivot without row fields shows only its last row, which is on no page.
    const isOwnList = !this.hasLevels() && !this.inputs.pivot();
    return isOwnList ? this.rowCount() : this.shownItems().length;
  });

  /** The rows shown on all the pages, group rows among them; of a server those of its page. */
  readonly shownItems = computed<readonly DataItem<T>[]>(() => this.levels().items());

  /** How many of them are before the first one displayed; none with a server. */
  readonly firstIndex = computed(() => this.range()?.start ?? 0);

  /**
   * How many of what is paged are before the first one displayed: of a server, the rows or the
   * outermost groups or rows on the pages before its answer.
   */
  readonly countBefore = computed(() => {
    const remote = this.inputs.remote();
    if (remote === null) {
      return this.firstIndex();
    }
    const answered = remote.answered();
    return answered ? answered.page * answered.size : 0;
  });

  /**
   * The rows in displayed order, group rows among them (#285): the pager's range of what is shown,
   * else all of it (#269).
   */
  readonly items = computed<readonly DataItem<T>[]>(() => {
    const rows = this.shownItems();
    const range = this.range();
    return range ? rows.slice(range.start, range.end) : rows;
  });

  /** What the pager cuts out of the rows; the page of a server comes cut. */
  private range(): RowRange | null {
    return this.inputs.remote() === null ? this.inputs.range() : null;
  }

  /** The key of each displayed row, in displayed order. */
  readonly keys = computed(() => this.items().map((item) => this.keyOf(item)));

  /** The view rows, but for those that are in no group of the server, which are not shown. */
  readonly rowsInView = computed(() =>
    this.hasServerGroups()
      ? this.rowGroups.groups().flatMap((group) => group.rows)
      : this.viewRows(),
  );

  /** The keys of the view rows, on every page, for the selection (#275); read only on demand. */
  readonly viewKeys = computed(() => {
    const keys = this.rowsInView().map((row) => this.inputs.rowKey(row));
    // A server sends the rows that are there only for those under them too.
    return this.hasServerTree() ? keys.filter((key) => !this.treeRows.isContext(key)) : keys;
  });

  /**
   * The keys of every row, whatever the filters (#275); read only on demand. `null` with a server,
   * which has rows that are not here.
   */
  readonly allKeys = computed<ReadonlySet<unknown> | null>(() =>
    this.inputs.remote() === null
      ? new Set(this.source().map((row) => this.inputs.rowKey(row)))
      : null,
  );

  /** Whether the grid has rows to show; a pivot may have only its last one, which is pinned. */
  readonly hasRows = computed(() => {
    const pivot = this.inputs.pivot();
    return (pivot ? pivot.total().group.count : this.items().length) > 0;
  });

  /** The rows pinned at the top, none while there are no data rows (#270, D2) and in a pivot. */
  private readonly topItems = computed<readonly T[]>(() =>
    this.hasRows() && !this.inputs.pivot() ? unwrap(this.inputs.pinnedTopRows()) : [],
  );

  /**
   * The rows pinned at the bottom, none while there are no data rows (#270, D2). A pivot has its
   * own in their place (#888, D12).
   */
  private readonly bottomItems = computed<readonly PinnedItem<T>[]>(() => {
    if (!this.hasRows()) {
      return [];
    }
    const pivot = this.inputs.pivot();
    return pivot ? [pivot.total()] : unwrap(this.inputs.pinnedBottomRows());
  });

  /** The app's pinned rows, top then bottom: those `RowLayout` gives their least height. */
  readonly pinnedItems = computed(() => [...this.topItems(), ...appRowsOf(this.bottomItems())]);

  /** The app's row pinned at a place; `null` for the last row of a pivot, or for none. */
  pinnedAt(section: 'top' | 'bottom', index: number): T | null {
    const item = this.itemsOf(section)[index];
    return item === undefined || !isAppRow(item) ? null : item;
  }

  /** The app's row at an index of the data rows; `null` for a group row, or for none. */
  rowAt(index: number): T | null {
    const item = this.items()[index];
    return item === undefined || !isAppRow(item) ? null : item;
  }

  /**
   * Where an open row is among those shown on all the pages, group rows included; -1 when it is
   * not. Of a server it knows those of the page.
   */
  shownIndexOf(key: unknown): number {
    return this.shownItems().findIndex((item) => this.keyOf(item) === key);
  }

  /** The rows displayed from an index on, those of the next pages too. */
  itemsFrom(index: number): readonly DataItem<T>[] {
    return this.shownItems().slice(this.firstIndex() + index);
  }

  /** Whether the first row shown is the first of all the pages. */
  startsAtFirstRow(): boolean {
    return this.firstIndex() === 0;
  }

  /**
   * Where a data row is among those with it in a group or under a row, on all the pages; `null`
   * without levels.
   */
  placeInLevel(index: number): TreePlace | null {
    const place = this.levels().placeAt(this.firstIndex() + index);
    return place?.level === 1 && this.isServerPage() ? this.onAllPages(place) : place;
  }

  /** The place of an outermost group or row, from that on the page of a server (#988). */
  private onAllPages({ level, position }: TreePlace): TreePlace {
    return {
      level,
      position: position === null ? null : this.countBefore() + position,
      count: this.topCountOnAllPages(),
    };
  }

  /**
   * How many outermost groups or rows a server has; `null` when it did not say, or said fewer than
   * there are up to here, as when it lost some after it gave this page.
   */
  private topCountOnAllPages(): number | null {
    const total = this.inputs.remote()?.count()?.total ?? null;
    const upToHere = this.countBefore() + (this.topCount() ?? 0);
    return total !== null && total >= upToHere ? total : null;
  }

  /** Whether the rows shown are one page of a server, not a list. */
  private isServerPage(): boolean {
    return this.inputs.remote()?.answered()?.isList === false;
  }

  /** The rows of a section, group rows among the data rows. */
  itemsOf(section: RowSection): readonly DataItem<T>[] {
    const items = { top: this.topItems, data: this.items, bottom: this.bottomItems };
    return items[section]();
  }

  /** How many rows each section holds, compared by value: an unchanged count is no change. */
  readonly counts = computed<RowCounts>(
    () => ({
      top: this.topItems().length,
      data: this.items().length,
      bottom: this.bottomItems().length,
    }),
    { equal: sameCounts },
  );

  /** The top rows as the template renders them. */
  readonly topRows = computed(() => this.entriesOf('top', this.topItems()));

  /** The bottom rows as the template renders them. */
  readonly bottomRows = computed(() => this.entriesOf('bottom', this.bottomItems()));

  /** The row keys of each section, for focus and dev warnings. */
  readonly sectionKeys = computed<RowKeys>(() => ({
    top: this.topRows().map((entry) => entry.key),
    data: this.keys(),
    heirOf: (key) => this.levels().heirOf(key),
    bottom: this.bottomRows().map((entry) => entry.key),
  }));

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
        id: `${this.idPrefix}-sort-${domIdPart(key.columnId)}`,
        text: texts.sortKey(
          index + 2,
          key.direction === 'asc' ? texts.sortAscending : texts.sortDescending,
        ),
      }));
  });

  constructor(
    private readonly inputs: RowModelInputs<T>,
    private readonly idPrefix: string,
  ) {
    this.rowGroups = new RowGroups<T>({
      ...inputs,
      viewRows: this.viewRows,
      sortKeys: this.sortKeys,
      textOrder: this.textOrder,
      canGroup: this.canGroup,
    });
    this.treeRows = new TreeRows<T>({
      ...inputs,
      source: this.source,
      sortedRows: this.sortedRows,
      viewRows: this.viewRows,
      userFilters: computed(() =>
        inputs.remote() === null ? this.userFilters() : this.answeredFilters(),
      ),
      topCountOf: (loaded) => this.countOf(loaded),
    });
  }

  /** Where {@link distinctValues} has the values of a column from (#283, D10). */
  filterValuesFrom(columnId: string): FilterValuesFrom {
    if (this.inputs.remote() === null) {
      return 'rows';
    }
    const column = this.inputs.columns().find((candidate) => candidate.id === columnId);
    return column?.filterValues || column?.type === 'boolean' ? 'given' : 'nowhere';
  }

  /**
   * The values of a column in all the rows, whatever the filters (#273, D11), else the ones its
   * column gives.
   */
  distinctValues(columnId: string): readonly DistinctValue[] {
    const column = this.inputs.columns().find((candidate) => candidate.id === columnId);
    if (!column) {
      return [];
    }
    const { intl } = this.inputs;
    if (this.inputs.remote() !== null) {
      return givenValues(column, intl.texts());
    }
    const { value, text } = resolveColumn(column, intl.locale(), intl.texts());
    const order = sortColumn(column, value, text, this.textOrder());
    return distinctValues(this.source(), valueKeyOf(column, value, text), text, order);
  }

  /** A column as the filters read it; only for the id of one there is. */
  private filterColumn(columnId: string): FilterColumn<T> {
    const { intl } = this.inputs;
    const column = this.columnsById().get(columnId)!;
    const { value, text } = resolveColumn(column, intl.locale(), intl.texts());
    return { column, value, text, fold: this.textFold() };
  }

  private keyOf(item: DataItem<T>): unknown {
    return isAppRow(item) ? this.inputs.rowKey(item) : item.key;
  }

  private entriesOf(section: RowSection, items: readonly PinnedItem<T>[]): PinnedRowEntry<T>[] {
    const counts = this.counts();
    return items.map((item, index) => ({
      item,
      key: this.keyOf(item),
      index,
      logicalRow: rowOf(section, index, counts),
    }));
  }
}
