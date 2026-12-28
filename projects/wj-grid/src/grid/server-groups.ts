import { type Signal, computed, isDevMode } from '@angular/core';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { RemotePort } from '../core/contracts/remote-port';
import { GroupGap } from '../core/logic/group-gap';
import { type GroupKey, type GroupRow, groupPath } from '../core/logic/group-rows';
import { type GroupContent, placeInGroups } from '../core/logic/place-in-groups';
import { valueKeyOf } from '../core/logic/value-key';

/** What {@link ServerGroups} reads. */
export interface ServerGroupsInputs<T> {
  readonly remote: Signal<Pick<RemotePort, 'groups'> | null>;
  /** The loaded rows, with what the app changed. */
  readonly viewRows: Signal<readonly T[]>;
  /** Every column, the hidden ones too, by id. */
  readonly columns: Signal<ReadonlyMap<string, WjGridResolvedColumn<T>>>;
  readonly rowKey: (row: T) => unknown;
  readonly keyFor: (path: string) => GroupKey;
}

/** The groups that a server sent, with the loaded rows in them (#785). */
export class ServerGroups<T> {
  /** As they were sent; `null` while no server groups the rows shown. */
  readonly sent = computed(() => this.inputs.remote()?.groups() ?? null);

  private readonly placed = computed(() => {
    const sent = this.sent();
    if (sent === null) {
      return null;
    }
    const { viewRows, rowKey, keyFor } = this.inputs;
    const pathOf = (row: T): string => this.pathOf(row, sent.columnIds);
    const placed = placeInGroups(sent, viewRows(), { rowKey, pathOf, keyFor });
    this.warnOf(placed.differing !== undefined, placed.strays.length > 0);
    return placed;
  });

  /** The outermost ones. */
  readonly groups = computed<readonly GroupRow<T>[]>(() => this.placed()?.groups ?? []);

  /** The text that stands for the value of a row, by column id. */
  private readonly keysOf = computed(
    () =>
      new Map(
        [...this.inputs.columns()].map(([id, { source, value, text }]) => [
          id,
          valueKeyOf(source, value, text),
        ]),
      ),
  );

  private readonly warned = new Set<string>();

  constructor(private readonly inputs: ServerGroupsInputs<T>) {}

  /** The path of the innermost group that the values of a row give, by these columns. */
  pathOf(row: T, columnIds: readonly string[]): string {
    const keysOf = this.keysOf();
    return groupPath(
      columnIds.map((columnId) => ({ columnId, key: keysOf.get(columnId)?.(row) ?? null })),
    );
  }

  /** The row for what is not loaded of a group; `null` when everything is. */
  gapOf(group: GroupRow<T>): GroupGap<T> | null {
    const content = this.contentOf(group);
    if (this.sent() === null || (content?.hasEnded && !this.isBlank(group))) {
      return null;
    }
    // Another block, another row: focus goes to the first row that came. No path of a group ends so.
    const path = `${group.key.path}/gap/${content?.blocks ?? 0}`;
    return new GroupGap(this.inputs.keyFor(path), group);
  }

  /** Whether a block of a group is here, and not from before a reload. */
  isRead(group: GroupRow<T>): boolean {
    return (this.contentOf(group)?.blocks ?? 0) > 0 && !this.isOld(group);
  }

  /** Whether what is here of a group is from before a reload. */
  isOld(group: GroupRow<T>): boolean {
    return this.contentOf(group)?.isOld ?? false;
  }

  /** Whether a group is old and drafts took all its rows: without a row nothing would read it. */
  private isBlank(group: GroupRow<T>): boolean {
    return this.isOld(group) && this.loadedIn(group) === 0;
  }

  /** Whether the content of a group is that of groups, not of rows. */
  hasGroups(group: GroupRow<T>): boolean {
    return group.level < (this.sent()?.columnIds.length ?? 0);
  }

  /**
   * How many groups or rows are directly in a group, or in the grid for `null`, as far as is known:
   * those here when all are, else what the server says; `undefined` when that cannot be.
   */
  sizeOf(group: GroupRow<T> | null): number | undefined {
    const content = this.contentOf(group);
    const here = this.loadedIn(group);
    const isOfRows = group !== null && !this.hasGroups(group);
    const said = isOfRows ? group.count : content?.total;
    if (content?.hasEnded) {
      return content.isOld ? Math.max(said ?? 0, here) : here;
    }
    // More is to come, so a number that is reached is wrong.
    return said !== undefined && said > here ? said : undefined;
  }

  /** How many groups or rows are here directly in a group, or in the grid for `null`. */
  loadedIn(group: GroupRow<T> | null): number {
    if (group === null) {
      return this.groups().length;
    }
    return this.hasGroups(group) ? group.groups.length : group.rows.length;
  }

  private contentOf(group: GroupRow<T> | null): GroupContent | undefined {
    const sent = this.sent();
    return group === null ? sent?.outermost : sent?.contents.get(group.key.path);
  }

  private warnOf(hasDiffering: boolean, hasStrays: boolean): void {
    if (hasDiffering) {
      this.warnOnce(DIFFERING);
    }
    if (hasStrays) {
      this.warnOnce(STRAYS);
    }
  }

  private warnOnce(message: string): void {
    if (isDevMode() && !this.warned.has(message)) {
      this.warned.add(message);
      console.warn(`wj-grid: ${message}`);
    }
  }
}

const DIFFERING =
  'the "key" that "loadGroups" gives a group is not the value of its rows as the grid has it: ' +
  'its text, the day of a date as "2026-12-31", or what the "valueKey" of the column returns.';
const STRAYS =
  'some rows are in no group of the server and are not shown; call "reload()" to have their groups.';
