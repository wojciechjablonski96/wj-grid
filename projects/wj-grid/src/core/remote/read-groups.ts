import type { RemoteOwner } from '../contracts/remote-port';
import {
  type GroupContent,
  SentGroup,
  type SentGroups,
  pathsAround,
} from '../logic/place-in-groups';
import type { ReadContent } from './content-requests';
import { LoadedList } from './loaded-list';
import type { TopEntries } from './remote-contents';
import type { RemoteEntry } from './remote-reader';
import { RowPlaces } from './row-places';

/** The groups that answer one question, with what was read of each and the rows' places (#785). */
export class ReadGroups<T> {
  private outermost: GroupContent = {
    groups: [],
    blocks: 0,
    total: undefined,
    hasEnded: true,
    isOld: false,
  };
  /** The paths of the outermost groups on pages that are kept, not shown. */
  private elsewhere: ReadonlySet<string> = new Set();
  private readonly contents = new Map<string, ReadContent<T>>();
  private readonly places: RowPlaces<T>;

  constructor(
    private readonly groupBy: readonly string[],
    private readonly owner: () => RemoteOwner,
    private readonly isPivot: boolean,
  ) {
    this.places = new RowPlaces<T>({
      rowKey: (row) => this.owner().rowKey(row),
      pathOf: (row) => this.pathOf(row),
    });
  }

  /** The outermost groups are there. The content of those that are no more goes with them. */
  show({ shown, kept }: TopEntries<T>): void {
    const { entries, ...block } = shown;
    const groups = groupsAmong(entries);
    const paths = new Set(groups.map(({ path }) => path));
    const keptPaths = groupsAmong(kept).map(({ path }) => path);
    const elsewhere = new Set(keptPaths.filter((path) => !paths.has(path)));
    const before = [...this.outermost.groups.map(({ path }) => path), ...this.elsewhere];
    this.drop(before.filter((path) => !paths.has(path) && !elsewhere.has(path)));
    this.outermost = { ...block, groups, isOld: false };
    this.elsewhere = elsewhere;
    this.places.addGroups(groups);
  }

  /** The pages that are not shown are kept no more. */
  forgetElsewhere(): void {
    this.drop([...this.elsewhere]);
    this.elsewhere = new Set();
  }

  /** The groups are asked for again: what was read of them is old from now on. */
  age(): void {
    for (const [path, content] of [...this.contents]) {
      if (content.entries.length > 0 && this.has(path)) {
        content.isOld = true;
      } else {
        this.dropContent(path);
      }
    }
  }

  has(path: string): boolean {
    return this.places.counts.has(path);
  }

  contentOf(path: string): ReadContent<T> {
    const content = this.contents.get(path) ?? {
      list: new LoadedList<RemoteEntry<T>>((entry) => this.keyOf(entry)),
      entries: [],
      total: undefined,
      hasEnded: false,
      isOld: false,
    };
    this.contents.set(path, content);
    return content;
  }

  /** Whether a group has rows in it, not groups. */
  isInnermost(path: string): boolean {
    return pathsAround(path).length === this.groupBy.length;
  }

  /** Whether a group is all there as it came: an innermost one of a pivot (#889, D8). */
  isWhole(path: string): boolean {
    return this.isPivot && this.isInnermost(path);
  }

  /** Entries came for a group: they go after those there, or take the place of old ones. */
  add(path: string, came: readonly RemoteEntry<T>[], total: number | undefined): void {
    const content = this.contentOf(path);
    const before = content.isOld ? [] : content.entries;
    if (this.isInnermost(path)) {
      this.addRows(path, came as readonly T[], total);
    } else {
      this.addGroups(path, came as readonly SentGroup[]);
    }
    content.entries = [...before, ...came];
    content.total = total;
    content.isOld = false;
  }

  /**
   * The rows of an answer that another group has for sure: they belong there by their values, and
   * were not read before a reload.
   */
  thoseAtHome(rows: readonly T[], path: string): readonly T[] {
    return rows.filter((row) => {
      const holder = this.places.groupOf(row);
      const isElsewhere = holder !== undefined && holder !== path;
      return isElsewhere && holder === this.pathOf(row) && !this.contents.get(holder)?.isOld;
    });
  }

  /** The app changed the loaded rows. Returns the outermost groups that are left. */
  change(before: readonly T[], after: readonly T[]): readonly SentGroup[] {
    const groupsBefore = new Map(before.map((row) => [this.keyOf(row), this.places.groupOf(row)]));
    this.places.change(before, after);
    this.shareOut(after, (row) => {
      const group = groupsBefore.get(this.keyOf(row));
      return group !== undefined && group !== this.places.groupOf(row);
    });
    const { groups, total } = this.outermost;
    const left = this.withoutEmptied(groups);
    this.outermost = { ...this.outermost, groups: left, total: less(total, groups, left) };
    return left;
  }

  /** The groups shown, for the grid. */
  toSent(): SentGroups {
    const isHere = ([path]: readonly [string, unknown]): boolean => !this.isElsewhere(path);
    return {
      columnIds: this.groupBy,
      isPivot: this.isPivot,
      outermost: this.outermost,
      contents: new Map(
        [...this.contents]
          .filter(isHere)
          .map(([path, { list, entries, total, hasEnded, isOld }]) => {
            return [
              path,
              { groups: groupsAmong(entries), blocks: list.pages, total, hasEnded, isOld },
            ];
          }),
      ),
      counts: new Map([...this.places.counts].filter(isHere)),
      places: new Map(this.places.places),
    };
  }

  /** The rows as the groups shown have them, then those of groups that are not there. */
  rowsInOrder(): readonly T[] {
    const left = new Map(this.contents);
    const lists: (readonly T[])[] = [];
    const visit = (groups: readonly SentGroup[]): void => {
      for (const { path } of groups) {
        const entries = left.get(path)?.entries ?? [];
        left.delete(path);
        if (this.isInnermost(path)) {
          lists.push(entries as readonly T[]);
        } else {
          visit(entries as readonly SentGroup[]);
        }
      }
    };
    visit(this.outermost.groups);
    left.forEach(({ entries }, path) => {
      if (this.isInnermost(path) && !this.isElsewhere(path)) {
        lists.push(entries as readonly T[]);
      }
    });
    return lists.flat();
  }

  private addRows(path: string, rows: readonly T[], total: number | undefined): void {
    this.takeAway(rows, path);
    const { isOld, entries } = this.contentOf(path);
    if (isOld) {
      this.places.removeRows(path, entries as readonly T[]);
    }
    this.places.addRows(path, rows);
    if (total !== undefined) {
      this.places.counts.set(path, total);
    }
  }

  private addGroups(path: string, groups: readonly SentGroup[]): void {
    const { isOld, entries } = this.contentOf(path);
    if (isOld) {
      this.drop(pathsGone(entries as readonly SentGroup[], groups));
    }
    this.places.addGroups(groups);
  }

  /** Takes rows that came for a group out of the others: the latest answer is right. */
  private takeAway(rows: readonly T[], path: string): void {
    const keys = new Set(rows.map((row) => this.keyOf(row)));
    const others = new Set(rows.map((row) => this.places.groupOf(row)));
    others.delete(path);
    for (const other of others) {
      const content = other === undefined ? undefined : this.contents.get(other);
      if (content) {
        this.replace(
          content,
          content.entries.filter((row) => !keys.has(this.keyOf(row))),
        );
      }
    }
  }

  /** Gives each group its rows of the list; those that came from another group go last. */
  private shareOut(rows: readonly T[], isMoved: (row: T) => boolean): void {
    const innermost = [...this.contents.keys()].filter((path) => this.isInnermost(path));
    const shares = new Map(innermost.map((path): [string, T[]] => [path, []]));
    const inOrder = [...rows.filter((row) => !isMoved(row)), ...rows.filter(isMoved)];
    for (const row of inOrder) {
      const path = this.places.groupOf(row)!;
      const share = shares.get(path) ?? [];
      share.push(row);
      shares.set(path, share);
    }
    shares.forEach((share, path) => this.replace(this.contentOf(path), share));
  }

  /** The app changed what a group has. */
  private replace(content: ReadContent<T>, entries: readonly RemoteEntry<T>[]): void {
    content.list.change(content.entries, entries);
    content.entries = entries;
  }

  /** The groups without those that nothing is left in; so are the groups in them. */
  private withoutEmptied(groups: readonly SentGroup[]): readonly SentGroup[] {
    const left = groups.filter(({ path }) => {
      const content = this.contents.get(path);
      if (content && !this.isInnermost(path)) {
        this.takeOutEmptied(content);
      }
      const isEmptied = content?.hasEnded && !content.isOld && content.entries.length === 0;
      return !isEmptied;
    });
    this.drop(pathsGone(groups, left));
    return left;
  }

  private takeOutEmptied(content: ReadContent<T>): void {
    const { entries, total } = content;
    const left = this.withoutEmptied(entries as readonly SentGroup[]);
    if (left.length < entries.length) {
      content.total = less(total, entries, left);
      this.replace(content, left);
    }
  }

  /** Groups are no more, and with them all that is in them. */
  private drop(gone: readonly string[]): void {
    if (gone.length === 0) {
      return;
    }
    const paths = new Set(gone);
    const isGone = (path: string): boolean => pathsAround(path).some((one) => paths.has(one));
    [...this.contents.keys()].filter(isGone).forEach((path) => this.dropContent(path));
    this.places.removeGroups(isGone);
  }

  private dropContent(path: string): void {
    const entries = this.contents.get(path)?.entries ?? [];
    this.contents.delete(path);
    if (this.isInnermost(path)) {
      this.places.removeRows(path, entries as readonly T[]);
    }
  }

  private isElsewhere(path: string): boolean {
    return this.elsewhere.size > 0 && this.elsewhere.has(pathsAround(path)[0]);
  }

  private keyOf(entry: RemoteEntry<T>): unknown {
    return entry instanceof SentGroup ? entry.path : this.owner().rowKey(entry);
  }

  /** The path of the innermost group that the values of a row give. */
  private pathOf(row: T): string {
    return this.owner().pathOf(row, this.groupBy);
  }
}

function groupsAmong<T>(entries: readonly RemoteEntry<T>[]): readonly SentGroup[] {
  return entries.filter((entry) => entry instanceof SentGroup);
}

function pathsGone(before: readonly SentGroup[], after: readonly SentGroup[]): readonly string[] {
  const left = new Set(after.map(({ path }) => path));
  return before.map(({ path }) => path).filter((path) => !left.has(path));
}

/** A number that may not be known, without the entries that went. */
function less(
  total: number | undefined,
  before: readonly unknown[],
  after: readonly unknown[],
): number | undefined {
  return total === undefined ? undefined : total - (before.length - after.length);
}
