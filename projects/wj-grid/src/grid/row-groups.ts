import { type Signal, computed } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import { type Total, totalOf } from '../core/logic/aggregates';
import { isBlank, isOrderedNumber } from '../core/logic/blank';
import { GroupFooter } from '../core/logic/group-footer';
import {
  type DataItem,
  type GroupItem,
  type GroupKey,
  type GroupLevel,
  GroupRow,
  groupRows,
  shownItems,
} from '../core/logic/group-rows';
import { type WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { resolveColumn } from '../core/logic/resolve-column';
import { tableCell } from '../core/logic/table-cell';
import type { TreePlace } from '../core/logic/row-tree';
import { type SortColumn, type SortSpec, sortColumn } from '../core/logic/sort-rows';
import type { TextOrder } from '../core/logic/text-order';
import { valueKeyOf } from '../core/logic/value-key';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnType } from '../core/model/wj-grid-column-base';
import type { WjGridTableCell } from '../core/model/wj-grid-table';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';

/** What {@link RowGroups} reads. */
export interface RowGroupsInputs<T> {
  /** The rows that pass the filters, in the order of the sort. */
  readonly viewRows: Signal<readonly T[]>;
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly groupBy: Signal<readonly string[]>;
  readonly openRowGroups: Signal<Readonly<Record<string, boolean>>>;
  readonly rowGroupsOpenByDefault: Signal<boolean>;
  readonly rowGroupFooters: Signal<boolean>;
  readonly sortKeys: Signal<readonly WjGridSortKey[]>;
  readonly textOrder: Signal<TextOrder>;
  readonly intl: WjGridIntl;
  readonly rowKey: (row: T) => unknown;
  /** Not with the rows of a server (#285, D13), nor in a tree (#286, D4). */
  readonly canGroup: Signal<boolean>;
}

/** The groups of the rows, which are open, and their totals (#285). */
export class RowGroups<T> {
  /** One key for each path, for the life of the grid: focus and heights follow it. */
  private readonly keys = new Map<string, GroupKey>();

  private readonly resolved = computed(() => {
    const { columns, intl } = this.inputs;
    return new Map(
      columns().map((column) => [column.id, resolveColumn(column, intl.locale(), intl.texts())]),
    );
  });

  /** How a column of each type without `format` writes a value; one formatter for all the groups. */
  private readonly defaultTexts = computed(() => {
    const { locale, texts } = this.inputs.intl;
    const textOf = (type: WjGridColumnType) =>
      resolveColumn<T>({ id: '', header: '', type }, locale(), texts()).textOf;
    return {
      text: textOf('text'),
      number: textOf('number'),
      date: textOf('date'),
      boolean: textOf('boolean'),
    };
  });

  /** The columns that take effect, the outermost first. */
  readonly columns = computed<readonly WjGridResolvedColumn<T>[]>(() => {
    if (this.inputs.groupBy().length === 0 || !this.inputs.canGroup()) {
      return [];
    }
    return [...new Set(this.inputs.groupBy())]
      .map((id) => this.resolved().get(id))
      .filter((column) => column?.source.groupable === true)
      .map((column) => column!);
  });

  readonly isGrouped = computed(() => this.columns().length > 0);

  /** The outermost groups; none while the rows are not grouped. */
  readonly groups = computed<readonly GroupRow<T>[]>(() => {
    const levels = this.columns().map((column) => this.levelOf(column));
    return levels.length === 0
      ? []
      : groupRows(this.inputs.viewRows(), levels, (path) => this.keyFor(path));
  });

  /** The footer of each group; none when no column has a total to show in it (D6). */
  private readonly footers = computed(() => {
    const footers = new Map<GroupRow<T>, GroupFooter<T>>();
    const hasTotals = this.inputs.columns().some(({ aggregate }) => aggregate !== undefined);
    if (this.inputs.rowGroupFooters() && hasTotals) {
      // No path of a group ends like this: they are JSON.
      this.eachGroup((group) =>
        footers.set(group, new GroupFooter(this.keyFor(`${group.key.path}/footer`), group)),
      );
    }
    return footers;
  });

  private readonly footerKeys = computed(
    () => new Set<unknown>([...this.footers().values()].map(({ key }) => key)),
  );

  /** The rows shown, on every page: without groups the very list of the app's rows. */
  readonly items = computed<readonly DataItem<T>[]>(() =>
    this.isGrouped()
      ? shownItems(
          this.groups(),
          (group) => this.isOpen(group),
          (group) => this.footers().get(group) ?? null,
        )
      : this.inputs.viewRows(),
  );

  /** Every row, on every page, as if each group were open (#290). */
  allItems(): readonly DataItem<T>[] {
    return this.isGrouped()
      ? shownItems(
          this.groups(),
          () => true,
          (group) => this.footers().get(group) ?? null,
        )
      : this.inputs.viewRows();
  }

  /** For each row shown, the place of the last group row up to it. */
  private readonly lastGroupPlaces = computed(() => {
    let last = 0;
    return this.items().map((item, index) => (last = item instanceof GroupRow ? index : last));
  });

  /** Each group by its key. */
  private readonly groupsByKey = computed(() => {
    const groups = new Map<unknown, GroupRow<T>>();
    this.eachGroup((group) => groups.set(group.key, group));
    return groups;
  });

  /** The innermost group of each row and footer by its key: long to make, so read only when a row is gone. */
  private readonly groupsByRow = computed(() => {
    const groups = new Map<unknown, GroupRow<T>>();
    this.footers().forEach(({ key, group }) => groups.set(key, group));
    this.eachGroup((group) => {
      if (group.groups.length === 0) {
        group.rows.forEach((row) => groups.set(this.inputs.rowKey(row), group));
      }
    });
    return groups;
  });

  /**
   * The totals asked for: gone with their group, and all of them when the columns change. Each is a
   * signal, as the `value` and the `aggregate` of a column may read signals of the app.
   */
  private readonly totals = computed(() => {
    this.resolved();
    return new WeakMap<GroupRow<T>, Map<string, Signal<Total<T>>>>();
  });

  constructor(private readonly inputs: RowGroupsInputs<T>) {}

  isOpen(group: GroupRow<T>): boolean {
    const { path } = group.key;
    const open = this.inputs.openRowGroups();
    return Object.hasOwn(open, path) ? open[path] : this.inputs.rowGroupsOpenByDefault();
  }

  /**
   * The group row that stands for a row or a group no longer shown: that of the outermost closed
   * group around it. `null` when none of them is closed, so something else took it away.
   */
  heirOf(key: unknown): GroupKey | null {
    if (!this.isGrouped()) {
      return null;
    }
    // A group is not hidden by itself.
    const itself = this.groupWith(key);
    let group = itself ? itself.parent : this.groupsByRow().get(key);
    let heir: GroupKey | null = null;
    while (group) {
      heir = this.isOpen(group) ? heir : group.key;
      group = group.parent;
    }
    return heir;
  }

  /** The group with this key; `null` when the key is of no group there is. */
  groupWith(key: unknown): GroupRow<T> | null {
    return this.groupsByKey().get(key) ?? null;
  }

  /** The innermost group of a row; `null` when it is in none. */
  groupOfRow(key: unknown): GroupRow<T> | null {
    return this.isGrouped() ? (this.groupsByRow().get(key) ?? null) : null;
  }

  /** Whether a key is that of a footer. */
  isFooter(key: unknown): boolean {
    return this.footerKeys().has(key);
  }

  /** Where the row at `index` of {@link items} is among the groups; `null` without groups. */
  placeAt(index: number): TreePlace | null {
    if (!this.isGrouped() || index >= this.items().length) {
      return null;
    }
    const item = this.items()[index];
    if (item instanceof GroupRow) {
      const siblings = item.parent?.groups ?? this.groups();
      const count = item.parent ? this.countIn(item.parent) : siblings.length;
      return { level: item.level, position: siblings.indexOf(item) + 1, count };
    }
    if (item instanceof GroupFooter) {
      const count = this.countIn(item.group);
      return { level: item.group.level + 1, position: count, count };
    }
    const groupPlace = this.lastGroupPlaces()[index];
    const group = this.items()[groupPlace] as GroupRow<T>;
    return { level: group.level + 1, position: index - groupPlace, count: this.countIn(group) };
  }

  /** The rows or groups directly in a group, its footer with them. */
  private countIn(group: GroupRow<T>): number {
    return (group.groups.length || group.rows.length) + (this.footers().has(group) ? 1 : 0);
  }

  eachGroup(visit: (group: GroupRow<T>) => void, groups = this.groups()): void {
    for (const group of groups) {
      visit(group);
      this.eachGroup(visit, group.groups);
    }
  }

  /** The value the rows of a group share, as its label says it (D5). */
  labelOf(group: GroupRow<T>): string {
    const texts = this.inputs.intl.texts();
    const column = this.resolved().get(group.columnId);
    if (group.valueKey === null || !column) {
      return texts.rowGroupBlank;
    }
    if (column.source.type === 'date' && column.source.valueKey) {
      // As a month: the day of one row would say something else.
      return group.valueKey;
    }
    if (column.source.type === 'date') {
      // The group is of a day: a format with the time would say that of one row.
      return this.defaultTexts().date(column.value(group.rows[0]), group.rows[0]);
    }
    // A format may leave a value without text.
    return column.text(group.rows[0]) || group.valueKey;
  }

  /** The total a row of a group shows: with footers, a group row has them only while closed (D6). */
  shownTotal(item: GroupItem<T>, column: WjGridResolvedColumn<T>): string {
    if (item instanceof GroupFooter) {
      return this.totalText(item.group, column);
    }
    return this.footers().has(item) && this.isOpen(item) ? '' : this.totalText(item, column);
  }

  /**
   * The total for a file, with what is behind the text (#290, D4, D5): only on the footer when there
   * is one, as a file has it for a closed group too.
   */
  totalCell(item: GroupItem<T>, column: WjGridResolvedColumn<T>): WjGridTableCell {
    const { aggregate, aggregateFormat, type } = column.source;
    if (aggregate === undefined || this.footers().has(item as GroupRow<T>)) {
      return { text: '' };
    }
    const group = item instanceof GroupFooter ? item.group : item;
    const text = this.totalText(group, column);
    if (aggregateFormat && type !== 'number') {
      return { text };
    }
    const { value, row } = this.totalOf(group, column);
    const isOfColumn = row !== undefined || typeof aggregate === 'function';
    const isFormatted = row !== undefined && column.source.format !== undefined;
    return tableCell(text, { value, type: isOfColumn ? type : 'number', isFormatted });
  }

  /** The text of a column's total in a group; `''` without one. */
  totalText(group: GroupRow<T>, column: WjGridResolvedColumn<T>): string {
    const { aggregate, aggregateFormat, type, format } = column.source;
    if (aggregate === undefined) {
      return '';
    }
    const total = this.totalOf(group, column);
    if (isBlank(total.value)) {
      return '';
    }
    if (aggregateFormat) {
      return aggregateFormat(total.value);
    }
    if (total.row !== undefined && format) {
      return format(total.value, total.row);
    }
    // Of no row, so not a value of the column: its default text, never its `format`.
    const isOfColumn = total.row !== undefined || typeof aggregate === 'function';
    const textOf = this.defaultTexts()[isOfColumn ? (type ?? 'text') : 'number'];
    return textOf(total.value, group.rows[0]);
  }

  private totalOf(group: GroupRow<T>, column: WjGridResolvedColumn<T>): Total<T> {
    const totals = this.totals().get(group) ?? new Map<string, Signal<Total<T>>>();
    this.totals().set(group, totals);
    const known = totals.get(column.id);
    if (known) {
      return known();
    }
    const total = computed(() =>
      totalOf(
        {
          aggregate: column.source.aggregate!,
          value: (row) => column.value(row),
          order: this.orderOf(column),
        },
        group.rows,
      ),
    );
    totals.set(column.id, total);
    return total();
  }

  private keyFor(path: string): GroupKey {
    const key = this.keys.get(path) ?? { path };
    this.keys.set(path, key);
    return key;
  }

  private levelOf(column: WjGridResolvedColumn<T>): GroupLevel<T> {
    return {
      columnId: column.id,
      keyOf: valueKeyOf(column.source, column.value, column.text),
      order: this.groupOrder(column),
    };
  }

  /** By the first sort key that says something of a whole group, then by their value (D2). */
  private groupOrder(column: WjGridResolvedColumn<T>): readonly SortSpec<GroupRow<T>>[] {
    const byValue = ofFirstRow(this.orderOf(column));
    const key = this.inputs
      .sortKeys()
      .find(({ columnId }) => columnId === column.id || this.hasTotal(columnId));
    if (key?.columnId === column.id) {
      return [{ column: byValue, direction: key.direction }];
    }
    const last = { column: byValue, direction: 'asc' as const };
    const sorted = key && this.resolved().get(key.columnId);
    return sorted ? [{ column: this.byTotal(sorted), direction: key.direction }, last] : [last];
  }

  private hasTotal(columnId: string): boolean {
    return this.resolved().get(columnId)?.source.aggregate !== undefined;
  }

  private byTotal(column: WjGridResolvedColumn<T>): SortColumn<GroupRow<T>> {
    const { aggregate, type } = column.source;
    if (aggregate === 'min' || aggregate === 'max') {
      const order = this.orderOf(column);
      const blank = sortColumn<unknown>({ id: '', header: '' }, () => null, String, this.order());
      return {
        keyOf: (group) => {
          const { row } = this.totalOf(group, column);
          return row === undefined ? blank.keyOf(null) : order.keyOf(row);
        },
        compare: (a, b, groupA, groupB) =>
          order.compare(a, b, this.totalOf(groupA, column).row!, this.totalOf(groupB, column).row!),
      };
    }
    const value = (group: GroupRow<T>): unknown => this.totalOf(group, column).value;
    const isOwn = typeof aggregate === 'function';
    const total = {
      id: column.id,
      header: column.header,
      type: isOwn ? type : ('number' as const),
      // The app's total of a column of texts may be a number.
      compare: isOwn && (type ?? 'text') === 'text' ? this.compareAny : undefined,
    };
    return sortColumn<GroupRow<T>>(total, value, (group) => String(value(group)), this.order());
  }

  /** Orders two numbers as such, and anything else as texts. */
  private readonly compareAny = (a: unknown, b: unknown): number =>
    isOrderedNumber(a) && isOrderedNumber(b)
      ? Number(a > b) - Number(a < b)
      : this.order().compare(String(a), String(b));

  private orderOf(column: WjGridResolvedColumn<T>): SortColumn<T> {
    return sortColumn(column.source, column.value, column.text, this.order());
  }

  private order(): TextOrder {
    return this.inputs.textOrder();
  }
}

/** Orders groups as their first rows would be: the rows of a group share the value. */
function ofFirstRow<T>(order: SortColumn<T>): SortColumn<GroupRow<T>> {
  return {
    keyOf: ({ rows }) => order.keyOf(rows[0]),
    compare: (a, b, groupA, groupB) => order.compare(a, b, groupA.rows[0], groupB.rows[0]),
  };
}
