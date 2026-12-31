import { type Signal, computed } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { LoadedContent } from '../core/contracts/content-loads-port';
import { type Pivot, PIVOT_ROWS_ID } from '../core/contracts/pivot-port';
import type { RemotePort } from '../core/contracts/remote-port';
import type { Total } from '../core/logic/aggregates';
import { isOrderedNumber } from '../core/logic/blank';
import { ofFirstRow } from '../core/logic/first-row-order';
import { GroupEnd } from '../core/logic/group-end';
import { GroupFooter } from '../core/logic/group-footer';
import { GroupGap } from '../core/logic/group-gap';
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
import type { TreePlace } from '../core/logic/row-tree';
import { type SortColumn, type SortSpec, sortColumn } from '../core/logic/sort-rows';
import type { TextOrder } from '../core/logic/text-order';
import { valueKeyOf } from '../core/logic/value-key';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridAggregateName } from '../core/model/wj-grid-aggregate';
import type { WjGridTableCell } from '../core/model/wj-grid-table';
import type { WjGridSortKey } from '../core/model/wj-grid-sort';
import type { ContentToRead, ServerContents } from './content-queue';
import { GroupTexts } from './group-texts';
import { ServerGroups } from './server-groups';
import type { ContentKey } from '../core/logic/content-key';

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
  /** The server that groups the rows; `null` when the grid does (#785). */
  readonly remote: Signal<Pick<RemotePort, 'groups'> | null>;
  /** Not with a server that does not group (#785, D1), nor in a tree (#286, D4). */
  readonly canGroup: Signal<boolean>;
  /** The pivot shown, whose cells are the totals; `null` without one (#888). */
  readonly pivot: Signal<Pivot<T> | null>;
}

/** The total of a column in a group, whether the grid shows it or not (#891, D7). */
export interface GroupTotal {
  /** `null` without a total there. */
  readonly value: unknown;
  /** Whether it is missing because of a formula that is wrong. */
  readonly isWrong: boolean;
  text(): string;
}

/** Of a column that adds nothing up. */
export const NO_TOTAL: GroupTotal = { value: null, isWrong: false, text: () => '' };

/** The groups of the rows, which are open, and their totals (#285). */
export class RowGroups<T> implements ServerContents {
  /** One key for each path, for the life of the grid: focus and heights follow it. */
  private readonly keys = new Map<string, GroupKey>();

  /** Every column by id, for the current language. */
  readonly resolved = computed(() => {
    const { columns, intl } = this.inputs;
    return new Map(
      columns().map((column) => [column.id, resolveColumn(column, intl.locale(), intl.texts())]),
    );
  });

  /** What the groups say. */
  readonly texts: GroupTexts<T>;

  /** The groups of a server; none of them without one. */
  readonly server: ServerGroups<T>;

  /**
   * The columns that take effect, the outermost first. Until a server answers, the groups shown are
   * by the columns before: {@link shownColumnIds}.
   */
  readonly columns = computed<readonly WjGridResolvedColumn<T>[]>(() => {
    if (this.inputs.groupBy().length === 0 || !this.inputs.canGroup()) {
      return [];
    }
    return [...new Set(this.inputs.groupBy())]
      .map((id) => this.resolved().get(id))
      .filter((column) => column?.source.groupable === true)
      .map((column) => column!);
  });

  /** The totals that a server is asked for (#785, D2), by column id: hidden columns have theirs. */
  readonly aggregates = computed(() => {
    const names: Record<string, WjGridAggregateName | 'custom'> = {};
    if (this.columns().length > 0) {
      for (const { id, aggregate } of this.inputs.columns()) {
        if (aggregate !== undefined) {
          names[id] = typeof aggregate === 'function' ? 'custom' : aggregate;
        }
      }
    }
    return names;
  });

  /** The columns that the groups shown are by. */
  readonly shownColumnIds = computed(() =>
    this.inputs.remote() === null
      ? this.columns().map(({ id }) => id)
      : (this.server.sent()?.columnIds ?? []),
  );

  /** The same as columns: those that are there. */
  readonly shownColumns = computed(() =>
    this.shownColumnIds()
      .map((id) => this.resolved().get(id))
      .filter((column) => column !== undefined),
  );

  readonly isGrouped = computed(() => this.shownColumnIds().length > 0);

  /** The outermost groups; none while the rows are not grouped. */
  readonly groups = computed<readonly GroupRow<T>[]>(() => {
    if (this.inputs.remote() !== null) {
      return this.server.groups();
    }
    const levels = this.columns().map((column) => this.levelOf(column));
    return levels.length === 0
      ? []
      : groupRows(this.inputs.viewRows(), levels, (path) => this.keyFor(path));
  });

  /** The footer of each group; none when no column has a total to show in it (D6). */
  private readonly footers = computed(() => {
    const footers = new Map<GroupRow<T>, GroupFooter<T>>();
    const hasTotals = this.inputs.columns().some(({ aggregate }) => aggregate !== undefined);
    // A pivot has its totals on the group rows, open or closed (#888, D11).
    if (this.inputs.rowGroupFooters() && hasTotals && !this.isPivoted()) {
      // No path of a group ends like this: they are JSON.
      this.eachGroup((group) =>
        footers.set(group, new GroupFooter(this.keyFor(`${group.key.path}/footer`), group)),
      );
    }
    return footers;
  });

  /** The rows at the end of each group: what stands for what is not loaded, then its footer. */
  private readonly ends = computed(() => {
    const ends = new Map<GroupRow<T>, readonly GroupEnd<T>[]>();
    this.eachGroup((group) => {
      const own = [this.server.gapOf(group), this.footers().get(group)];
      ends.set(
        group,
        own.filter((end) => !!end),
      );
    });
    return ends;
  });

  private readonly endKeys = computed(
    () => new Set<unknown>([...this.ends().values()].flat().map(({ key }) => key)),
  );

  /** The rows shown, on every page: without groups the very list of the app's rows. */
  readonly items = computed<readonly DataItem<T>[]>(() =>
    this.isGrouped()
      ? shownItems(
          this.groups(),
          (group) => this.isOpen(group),
          (group) => this.endsOf(group),
        )
      : this.ungrouped(),
  );

  /** Every row, on every page, as if each group were open (#290). */
  allItems(): readonly DataItem<T>[] {
    return this.isGrouped()
      ? shownItems(
          this.groups(),
          (group) => this.canOpen(group),
          (group) => this.endsOf(group),
        )
      : this.ungrouped();
  }

  /** The rows of the app, which a pivot never shows (#888, D11). */
  private ungrouped(): readonly T[] {
    return this.isPivoted() ? [] : this.inputs.viewRows();
  }

  /** What is after the rows of a group while it is open. */
  private endsOf(group: GroupRow<T>): readonly GroupEnd<T>[] {
    return this.ends().get(group) ?? [];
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

  /**
   * The innermost group of each row, and the group of each row at an end, by key: long to make, so
   * read only when a row is gone.
   */
  private readonly groupsByRow = computed(() => {
    const groups = new Map<unknown, GroupRow<T>>();
    this.eachGroup((group) => {
      this.endsOf(group).forEach(({ key }) => groups.set(key, group));
      if (group.groups.length === 0) {
        group.rows.forEach((row) => groups.set(this.inputs.rowKey(row), group));
      }
    });
    return groups;
  });

  constructor(private readonly inputs: RowGroupsInputs<T>) {
    const { intl, remote, rowKey, textOrder, viewRows } = inputs;
    const columns = this.resolved;
    this.texts = new GroupTexts({ columns, intl, textOrder });
    const keyFor = (path: string): GroupKey => this.keyFor(path);
    this.server = new ServerGroups({ columns, keyFor, remote, rowKey, viewRows });
  }

  private isPivoted(): boolean {
    return this.inputs.pivot() !== null;
  }

  /**
   * Whether a group can open: in a pivot the innermost ones have only rows of the app (#888). Those
   * in the others may not be here yet, with a server (#889, D8).
   */
  canOpen(group: GroupRow<T>): boolean {
    return !this.isPivoted() || group.level < this.shownColumnIds().length;
  }

  isOpen(group: GroupRow<T>): boolean {
    if (!this.canOpen(group)) {
      return false;
    }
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

  /** Whether a group is open, and so is every group around it. */
  isShownOpen(group: GroupRow<T>): boolean {
    return this.isOpen(group) && (group.parent === null || this.isShownOpen(group.parent));
  }

  /** What a server gave of the group with this path; `null` when the group is not there. */
  contentAt(path: ContentKey): LoadedContent | null {
    const group = this.groupWith(this.keys.get(String(path)));
    return (
      group && {
        hasGroups: this.server.hasGroups(group),
        isRead: this.server.isRead(group),
        isShownOpen: this.isShownOpen(group),
        loaded: this.server.loadedIn(group),
        size: this.server.sizeOf(group),
      }
    );
  }

  /** The innermost group of a row; `null` when it is in none. */
  groupOfRow(key: unknown): GroupRow<T> | null {
    return this.isGrouped() ? (this.groupsByRow().get(key) ?? null) : null;
  }

  /** The open groups that a server has more of, or has newer, the topmost first (#785, D4). */
  readonly toRead = computed<readonly ContentToRead[]>(() =>
    this.items().flatMap((item, index) => {
      if (item instanceof GroupRow && this.isOpen(item) && this.server.isOld(item)) {
        return [this.toReadAt(item, index + 1, this.lastIndexIn(item, index))];
      }
      const isRest = item instanceof GroupGap && !this.server.isOld(item.group);
      return isRest ? [this.toReadAt(item.group, index, index)] : [];
    }),
  );

  private toReadAt(group: GroupRow<T>, first: number, last: number): ContentToRead {
    // The first block of a group, or what takes the place of old rows, comes by itself.
    return { key: group.key.path, first, last, waitsForButton: this.server.isRead(group) };
  }

  /** Where the last row shown of a group is, whose own row is at `index`. */
  private lastIndexIn(group: GroupRow<T>, index: number): number {
    const items = this.items();
    let last = index;
    let next = items[last + 1];
    while (next !== undefined && !(next instanceof GroupRow && next.level <= group.level)) {
      last++;
      next = items[last + 1];
    }
    return last;
  }

  /** Whether a server has rows of some group, open or closed, that are not here or are old. */
  isPartial(): boolean {
    return this.groups().some((group) => !group.isComplete);
  }

  /** Which outermost group the row at `index` of {@link items} is of, or in; -1 without groups. */
  outermostIndexAt(index: number): number {
    let group = this.isGrouped() ? this.items()[this.lastGroupPlaces()[index]] : undefined;
    while (group instanceof GroupRow && group.parent) {
      group = group.parent;
    }
    return group instanceof GroupRow ? this.groups().indexOf(group) : -1;
  }

  /** Whether a key is that of a row at the end of a group. */
  isEnd(key: unknown): boolean {
    return this.endKeys().has(key);
  }

  /** Where the row at `index` of {@link items} is among the groups; `null` without groups. */
  placeAt(index: number): TreePlace | null {
    if (!this.isGrouped() || index >= this.items().length) {
      return null;
    }
    const item = this.items()[index];
    if (item instanceof GroupRow) {
      const siblings = item.parent?.groups ?? this.groups();
      const position = siblings.indexOf(item) + 1;
      return { level: item.level, position, count: this.countIn(item.parent) };
    }
    if (item instanceof GroupEnd) {
      const count = this.countIn(item.group);
      const isAfterAll = item instanceof GroupFooter;
      const position = isAfterAll ? count : this.server.loadedIn(item.group) + 1;
      return { level: item.group.level + 1, position, count };
    }
    const groupPlace = this.lastGroupPlaces()[index];
    const group = this.items()[groupPlace] as GroupRow<T>;
    return { level: group.level + 1, position: index - groupPlace, count: this.countIn(group) };
  }

  /**
   * The rows or groups directly in a group, or the outermost groups for `null`, the footer with
   * them; `null` when a server did not say how many.
   */
  private countIn(group: GroupRow<T> | null): number | null {
    const size = this.sizeOf(group);
    return size === undefined ? null : size + (group && this.footers().has(group) ? 1 : 0);
  }

  private sizeOf(group: GroupRow<T> | null): number | undefined {
    if (this.server.sent() !== null) {
      return this.server.sizeOf(group);
    }
    return group === null ? this.groups().length : group.groups.length || group.rows.length;
  }

  eachGroup(visit: (group: GroupRow<T>) => void, groups = this.groups()): void {
    for (const group of groups) {
      visit(group);
      this.eachGroup(visit, group.groups);
    }
  }

  /** The total a row of a group shows: with footers, a group row has them only while closed (D6). */
  shownTotal(item: GroupItem<T>, column: WjGridResolvedColumn<T>): string {
    const isOnFooter = item instanceof GroupRow && this.footers().has(item) && this.isOpen(item);
    if (isOnFooter || item instanceof GroupGap) {
      return '';
    }
    const group = this.groupOfTotal(item, column);
    return group ? this.texts.totalText(group, this.columnOfTotal(column)) : '';
  }

  /** The rows that a total counts; `null` for a cell of a pivot without rows (#888, D13). */
  private groupOfTotal(item: GroupItem<T>, column: WjGridResolvedColumn<T>): GroupRow<T> | null {
    const pivot = this.inputs.pivot();
    const group = item instanceof GroupRow ? item : item.group;
    return pivot ? pivot.cellGroup(group, column.id) : group;
  }

  /** The column that says how the total is made: of a pivot, that with the total chosen. */
  private columnOfTotal(column: WjGridResolvedColumn<T>): WjGridResolvedColumn<T> {
    return this.inputs.pivot()?.cellColumns().get(column.id) ?? column;
  }

  /**
   * The total for a file (#290, D4, D5): only on the footer when there is one, as a file has it for
   * a closed group too.
   */
  totalCell(item: GroupItem<T>, column: WjGridResolvedColumn<T>): WjGridTableCell {
    const isOnFooter = item instanceof GroupRow && this.footers().has(item);
    const group = isOnFooter ? null : this.groupOfTotal(item, column);
    const source = this.columnOfTotal(column);
    return group && source.source.aggregate !== undefined
      ? this.texts.totalCell(group, source)
      : { text: '' };
  }

  /** The total of a group wherever it is shown: on its row, on its footer or, open, nowhere. */
  totalIn(group: GroupRow<T>, column: WjGridResolvedColumn<T>): GroupTotal {
    const counted = this.groupOfTotal(group, column);
    const source = this.columnOfTotal(column);
    if (counted === null || source.source.aggregate === undefined) {
      return NO_TOTAL;
    }
    const { value, isWrong = false } = this.texts.totalOf(counted, source);
    return { value, isWrong, text: () => this.texts.totalText(counted, source) };
  }

  private keyFor(path: string): GroupKey {
    const key = this.keys.get(path) ?? { path };
    this.keys.set(path, key);
    return key;
  }

  /** The groups of a column by their value, whatever the sort: the headers of a pivot (#888, D6). */
  levelByValue(column: WjGridResolvedColumn<T>): GroupLevel<T> {
    return {
      columnId: column.id,
      keyOf: valueKeyOf(column.source, column.value, column.text),
      order: [{ column: ofFirstRow(this.texts.orderOf(column)), direction: 'asc' }],
    };
  }

  private levelOf(column: WjGridResolvedColumn<T>): GroupLevel<T> {
    return { ...this.levelByValue(column), order: this.groupOrder(column) };
  }

  /** By the first sort key that says something of a whole group, then by their value (D2). */
  private groupOrder(column: WjGridResolvedColumn<T>): readonly SortSpec<GroupRow<T>>[] {
    const byValue = ofFirstRow(this.texts.orderOf(column));
    const pivot = this.inputs.pivot();
    // The first column of a pivot has the values of every level (#888, D14).
    const ownId = pivot ? PIVOT_ROWS_ID : column.id;
    const key = this.inputs
      .sortKeys()
      .find(({ columnId }) => columnId === ownId || pivot !== null || this.hasTotal(columnId));
    if (key?.columnId === ownId) {
      return [{ column: byValue, direction: key.direction }];
    }
    const last = { column: byValue, direction: 'asc' as const };
    const sorted = key && (pivot ? pivot.cellColumns() : this.resolved()).get(key.columnId);
    return sorted ? [{ column: this.byTotal(sorted), direction: key.direction }, last] : [last];
  }

  private hasTotal(columnId: string): boolean {
    return this.resolved().get(columnId)?.source.aggregate !== undefined;
  }

  /** The total that the groups sort by; blank for a group that a pivot has no rows of there. */
  private sortedTotal(group: GroupRow<T>, column: WjGridResolvedColumn<T>): Total<T> {
    const counted = this.groupOfTotal(group, column);
    return counted ? this.texts.totalOf(counted, column) : { value: null };
  }

  private byTotal(column: WjGridResolvedColumn<T>): SortColumn<GroupRow<T>> {
    const { aggregate, type } = column.source;
    if (aggregate === 'min' || aggregate === 'max') {
      const order = this.texts.orderOf(column);
      const blank = sortColumn<unknown>({ id: '', header: '' }, () => null, String, this.order());
      return {
        keyOf: (group) => {
          const { row } = this.sortedTotal(group, column);
          return row === undefined ? blank.keyOf(null) : order.keyOf(row);
        },
        compare: (a, b, groupA, groupB) =>
          order.compare(
            a,
            b,
            this.sortedTotal(groupA, column).row!,
            this.sortedTotal(groupB, column).row!,
          ),
      };
    }
    const value = (group: GroupRow<T>): unknown => this.sortedTotal(group, column).value;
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

  private order(): TextOrder {
    return this.inputs.textOrder();
  }
}
