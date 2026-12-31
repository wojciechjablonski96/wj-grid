import { isDevMode, signal, untracked } from '@angular/core';
import type { RemoteOwner, RemoteView } from '../contracts/remote-port';
import { type SentGroup, type SentGroups, pathsAround } from '../logic/place-in-groups';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import { ContentRequests, type ReadContent } from './content-requests';
import { ReadGroups } from './read-groups';
import type { RemoteContents, TopEntries } from './remote-contents';
import type { RemoteBlock, RemoteEntry, RemoteReader } from './remote-reader';

/** Reads the content of the groups that a server sent, block by block (#785, D4). */
export class GroupContents<T> implements RemoteContents<T> {
  /** The groups with what was read of them; `null` while the rows shown are not grouped. */
  readonly sent = signal<SentGroups | null>(null);
  /** The loaded rows of the groups shown, in their order; `null` while they are not grouped. */
  readonly rows = signal<readonly T[] | null>(null);

  /** What the groups answer. */
  private view: RemoteView | null = null;
  private groups = this.noGroups([]);
  private readonly requests: ContentRequests<T, string>;
  readonly pending: ContentRequests<T, string>['pending'];
  private hasWarned = false;

  constructor(
    reader: Pick<RemoteReader<T, unknown>, 'read'>,
    /** How many entries a block has. */
    size: number,
    private readonly owner: () => RemoteOwner,
  ) {
    this.requests = new ContentRequests<T, string>(size, {
      read: (path, page, handler) =>
        reader.read({ view: this.view!, group: stepsOf(path), page, size }, handler),
      onRead: (path, last, came) => this.onRead(path, last, came),
      onFailed: (path, content, reason) => this.onFailed(path, content, reason),
    });
    this.pending = this.requests.pending;
  }

  isFor(view: RemoteView): boolean {
    return view.groupBy.length > 0;
  }

  start(view: RemoteView, top: TopEntries<T>): void {
    this.drop();
    this.groups = this.noGroups(view.groupBy);
    this.show(view, top);
  }

  startAgain(view: RemoteView, top: TopEntries<T>): void {
    this.requests.forgetAll();
    this.groups.age();
    this.show(view, top);
  }

  show(view: RemoteView, top: TopEntries<T>): void {
    this.view = view;
    this.groups.show(top);
    this.publish();
  }

  clear(): void {
    this.drop();
    this.sent.set(null);
    this.rows.set(null);
  }

  forgetElsewhere(): void {
    this.groups.forgetElsewhere();
    this.forgetGone();
  }

  ask(path: string): void {
    if (this.view !== null) {
      this.requests.ask(path, this.groups.contentOf(path));
    }
  }

  giveUp(path: string): void {
    this.requests.giveUp((pending) => pathsAround(pending).includes(path));
  }

  giveUpAll(): void {
    this.requests.giveUp(() => true);
  }

  change(change: (rows: readonly T[]) => readonly T[]): readonly SentGroup[] | null {
    const before = untracked(this.rows) ?? [];
    const after = change(before);
    if (after === before) {
      return null;
    }
    const left = this.groups.change(before, after);
    this.publish();
    // An answer read before the change would undo it.
    const underWay = this.requests.underWay();
    this.giveUpAll();
    underWay.forEach((path) => this.ask(path));
    return left;
  }

  private onRead(path: string, { total }: RemoteBlock<T>, came: readonly RemoteEntry<T>[]): void {
    const isInnermost = this.groups.isInnermost(path);
    const own = isInnermost ? this.withoutThoseAtHome(came as readonly T[], path) : came;
    this.groups.add(path, own, total);
    this.publish();
    this.owner().contentRead(path);
  }

  private onFailed(path: string, content: ReadContent<T>, reason: unknown): void {
    if (content.isOld && content.hasEnded) {
      // A row at the end of the old ones says so, and asks again.
      content.hasEnded = false;
      this.publish();
    }
    this.owner().contentFailed(path, reason);
  }

  /**
   * The rows that came for a group, without those that another has and that belong there by their
   * values: a server that ignores `group` would send them to and fro for ever.
   */
  private withoutThoseAtHome(rows: readonly T[], path: string): readonly T[] {
    const others = new Set(this.groups.thoseAtHome(rows, path));
    if (others.size > 0) {
      this.warnOfOtherRows();
    }
    return rows.filter((row) => !others.has(row));
  }

  private warnOfOtherRows(): void {
    if (isDevMode() && !this.hasWarned) {
      this.hasWarned = true;
      console.warn(
        'wj-grid: `load` answered with rows of another group: it must read only those of `group`.',
      );
    }
  }

  private drop(): void {
    this.requests.forgetAll();
    this.groups = this.noGroups([]);
    this.view = null;
  }

  private publish(): void {
    this.forgetGone();
    this.sent.set(this.groups.toSent());
    this.rows.set(this.groups.rowsInOrder());
  }

  /** Groups that are no more need nothing, and what failed for them says nothing. */
  private forgetGone(): void {
    this.requests.forget((path) => !this.groups.has(path));
  }

  private noGroups(groupBy: readonly string[]): ReadGroups<T> {
    return new ReadGroups<T>(groupBy, () => this.owner());
  }
}

function stepsOf(path: string): readonly WjGridGroupStep[] {
  const steps = JSON.parse(path) as readonly [string, string | null][];
  return steps.map(([columnId, key]) => ({ columnId, key }));
}
