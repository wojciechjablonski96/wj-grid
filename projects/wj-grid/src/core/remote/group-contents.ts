import { isDevMode, signal, untracked } from '@angular/core';
import type { PendingContent, RemoteOwner, RemoteView } from '../contracts/remote-port';
import {
  type GroupContent,
  SentGroup,
  type SentGroups,
  pathsAround,
} from '../logic/place-in-groups';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import { type ListPart, LoadedList } from './loaded-list';
import type { BlockRequest, RemoteBlock, RemoteEntry, RemoteReader } from './remote-reader';
import { RowPlaces } from './row-places';

/** The groups of a server, and what was read of each (#785, D4). */
interface Content<T> {
  readonly list: LoadedList<RemoteEntry<T>>;
  /** Of a group with groups in it those, else rows. */
  entries: readonly RemoteEntry<T>[];
  total: number | undefined;
  hasEnded: boolean;
}

/** A request under way. */
interface ContentRequest {
  giveUp: () => void;
}

const NONE_PENDING: ReadonlyMap<string, PendingContent> = new Map();

/** Reads the content of the groups that a server sent, block by block, and keeps it. */
export class GroupContents<T> {
  /** The groups with what was read of them; `null` while the rows shown are not grouped. */
  readonly sent = signal<SentGroups | null>(null);
  readonly pending = signal(NONE_PENDING);
  /** The loaded rows of all the groups, in the order of the groups. */
  readonly rows = signal<readonly T[]>([]);

  /** What the groups answer. */
  private view: RemoteView | null = null;
  private outermost: GroupContent = { groups: [], blocks: 0, total: undefined, hasEnded: true };
  private readonly contents = new Map<string, Content<T>>();
  private readonly requests = new Map<string, ContentRequest>();
  private places = this.noPlaces();
  private hasWarned = false;

  constructor(
    private readonly reader: Pick<RemoteReader<T, unknown>, 'read'>,
    /** How many entries a block has. */
    private readonly size: number,
    private readonly owner: () => RemoteOwner,
  ) {}

  /** The outermost groups are there; with `isNew` they replace those before, with their content. */
  show(view: RemoteView, outermost: GroupContent, isNew: boolean): void {
    if (isNew) {
      this.drop();
    }
    this.view = view;
    this.outermost = outermost;
    this.places.addGroups(outermost.groups);
    this.publish();
  }

  /** The rows shown are not grouped. */
  clear(): void {
    this.drop();
    this.sent.set(null);
    this.rows.set([]);
  }

  /** Asks for the next block of a group, unless it is under way or there is none. */
  ask(path: string): void {
    const content = this.contentOf(path);
    if (this.view === null || this.requests.has(path) || content.hasEnded) {
      return;
    }
    const { list, entries } = content;
    this.read(path, content, list.goOn(entries, this.size, list.pages + 1), entries.length);
  }

  giveUp(path: string): void {
    this.giveUpThose((pending) => pathsAround(pending).includes(path));
  }

  giveUpAll(): void {
    this.giveUpThose(() => true);
  }

  /** The app changes the loaded rows; `false` when it left them as they are. */
  change(change: (rows: readonly T[]) => readonly T[]): boolean {
    const before = untracked(this.rows);
    const after = change(before);
    if (after === before) {
      return false;
    }
    const groupsBefore = new Map(before.map((row) => [this.keyOf(row), this.places.groupOf(row)]));
    this.places.change(before, after);
    this.shareOut(after, (row) => {
      const group = groupsBefore.get(this.keyOf(row));
      return group !== undefined && group !== this.places.groupOf(row);
    });
    this.publish();
    // An answer read before the change would undo it.
    const underWay = [...this.requests.keys()];
    this.giveUpAll();
    underWay.forEach((path) => this.ask(path));
    return true;
  }

  /** Gives each group its rows of the list; those that came from another group go last. */
  private shareOut(rows: readonly T[], isMoved: (row: T) => boolean): void {
    const shares = new Map<string, T[]>();
    this.contents.forEach((content, path) => {
      if (this.isInnermost(path)) {
        shares.set(path, []);
      }
    });
    const inOrder = [...rows.filter((row) => !isMoved(row)), ...rows.filter(isMoved)];
    for (const row of inOrder) {
      const path = this.places.groupOf(row)!;
      const share = shares.get(path) ?? [];
      share.push(row);
      shares.set(path, share);
    }
    shares.forEach((share, path) => {
      const content = this.contentOf(path);
      content.list.change(content.entries, share);
      content.entries = share;
    });
  }

  /** Reads until `part` can be shown; its first `before` entries were there. */
  private read(
    path: string,
    content: Content<T>,
    part: ListPart<RemoteEntry<T>>,
    before: number,
  ): void {
    const request: ContentRequest = { giveUp: () => undefined };
    this.requests.set(path, request);
    this.setPending(path, 'loading');
    const block: BlockRequest = {
      view: this.view!,
      group: stepsOf(path),
      page: part.nextPage,
      size: this.size,
    };
    // An answer may come at once: then another request may have taken the place of this one.
    request.giveUp = this.reader.read(block, {
      next: (sent) => {
        const step = content.list.add(part, sent);
        if (!step.isComplete) {
          this.read(path, content, step.part, before);
          return;
        }
        content.hasEnded = step.hasEnded;
        this.onBlock(path, content, sent, step.part.entries.slice(before));
      },
      error: (reason) => {
        this.requests.delete(path);
        this.setPending(path, 'failed');
        this.owner().contentFailed(path, reason);
      },
    });
  }

  private onBlock(
    path: string,
    content: Content<T>,
    { total }: RemoteBlock<T>,
    added: readonly RemoteEntry<T>[],
  ): void {
    this.requests.delete(path);
    this.setPending(path, null);
    const isInnermost = this.isInnermost(path);
    const entries = isInnermost ? this.withoutThoseAtHome(added as readonly T[], path) : added;
    if (isInnermost) {
      this.takeAway(entries as readonly T[], path);
      this.places.addRows(path, entries as readonly T[]);
      if (total !== undefined) {
        this.places.counts.set(path, total);
      }
    } else {
      this.places.addGroups(entries as readonly SentGroup[]);
    }
    content.entries = [...content.entries, ...entries];
    content.total = total;
    this.publish();
    this.owner().contentRead(path);
  }

  /**
   * The rows that came for a group, without those that another has and that belong there by their
   * values: a server that ignores `group` would send them to and fro for ever.
   */
  private withoutThoseAtHome(rows: readonly T[], path: string): readonly T[] {
    const own = rows.filter((row) => {
      const holder = this.places.groupOf(row);
      return holder === undefined || holder === path || holder !== this.pathOf(row);
    });
    if (own.length < rows.length) {
      this.warnOfOtherRows();
    }
    return own;
  }

  private warnOfOtherRows(): void {
    if (isDevMode() && !this.hasWarned) {
      this.hasWarned = true;
      console.warn(
        'wj-grid: `load` answered with rows of another group: it must read only those of `group`.',
      );
    }
  }

  /** Takes rows that came for a group out of the others: the latest answer is right. */
  private takeAway(rows: readonly T[], path: string): void {
    const keys = new Set(rows.map((row) => this.keyOf(row)));
    const others = new Set(rows.map((row) => this.places.groupOf(row)));
    others.delete(path);
    for (const other of others) {
      const content = other === undefined ? undefined : this.contents.get(other);
      if (content) {
        const left = content.entries.filter((row) => !keys.has(this.keyOf(row)));
        content.list.change(content.entries, left);
        content.entries = left;
      }
    }
  }

  private giveUpThose(isMeant: (path: string) => boolean): void {
    for (const [path, request] of [...this.requests]) {
      if (isMeant(path)) {
        this.requests.delete(path);
        this.setPending(path, null);
        request.giveUp();
      }
    }
  }

  private setPending(path: string, state: PendingContent | null): void {
    this.pending.update((before) => {
      const pending = new Map(before);
      if (state === null) {
        pending.delete(path);
      } else {
        pending.set(path, state);
      }
      return pending;
    });
  }

  private drop(): void {
    this.giveUpAll();
    this.pending.set(NONE_PENDING);
    this.contents.clear();
    this.places = this.noPlaces();
    this.view = null;
  }

  private publish(): void {
    const contents = new Map<string, GroupContent>();
    this.contents.forEach(({ list, entries, total, hasEnded }, path) => {
      const groups = entries.filter((entry) => entry instanceof SentGroup);
      contents.set(path, { groups, blocks: list.pages, total, hasEnded });
    });
    this.sent.set({
      columnIds: this.view!.groupBy,
      outermost: this.outermost,
      contents,
      counts: new Map(this.places.counts),
      places: new Map(this.places.places),
    });
    this.rows.set(this.rowsInOrder());
  }

  /** The rows as the groups have them, then those of groups that are not there. */
  private rowsInOrder(): readonly T[] {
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
      if (this.isInnermost(path)) {
        lists.push(entries as readonly T[]);
      }
    });
    return lists.flat();
  }

  private contentOf(path: string): Content<T> {
    const content = this.contents.get(path) ?? {
      list: new LoadedList<RemoteEntry<T>>((entry) => this.keyOf(entry)),
      entries: [],
      total: undefined,
      hasEnded: false,
    };
    this.contents.set(path, content);
    return content;
  }

  private isInnermost(path: string): boolean {
    return stepsOf(path).length === this.view?.groupBy.length;
  }

  private keyOf(entry: RemoteEntry<T>): unknown {
    return entry instanceof SentGroup ? entry.path : this.owner().rowKey(entry);
  }

  private noPlaces(): RowPlaces<T> {
    return new RowPlaces<T>({
      rowKey: (row) => this.owner().rowKey(row),
      pathOf: (row) => this.pathOf(row),
    });
  }

  /** The path of the innermost group that the values of a row give. */
  private pathOf(row: T): string {
    return this.owner().pathOf(row, this.view?.groupBy ?? []);
  }
}

function stepsOf(path: string): readonly WjGridGroupStep[] {
  const steps = JSON.parse(path) as readonly [string, string | null][];
  return steps.map(([columnId, key]) => ({ columnId, key }));
}
