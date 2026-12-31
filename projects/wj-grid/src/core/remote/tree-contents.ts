import { computed, signal, untracked } from '@angular/core';
import type { RemoteOwner, RemoteView } from '../contracts/remote-port';
import { isFiltered } from '../logic/is-filtered';
import { ContentRequests, type ReadContent } from './content-requests';
import { type LeftRows, ReadTree } from './read-tree';
import type { ContentsHost, RemoteContents, TopEntries } from './remote-contents';
import type { BlockReader, RemoteBlock, RemoteEntry } from './remote-reader';
import type { SentTree, TreeRowFacts } from './sent-tree';
import { TreeWarnings } from './tree-warnings';
import type { ContentKey } from '../logic/content-key';

/** Reads the rows under the rows that a server sent, block by block (#885). */
export class TreeContents<T> implements RemoteContents<T> {
  /** The rows of a tree are not grouped. */
  readonly sent = signal(null).asReadonly();
  readonly tree = signal<SentTree<T> | null>(null);
  readonly rows = computed(() => this.tree()?.rows ?? null);
  readonly pending: ContentRequests<T, ContentKey>['pending'];

  /** What the rows answer. */
  private view: RemoteView | null = null;
  private readonly warnings = new TreeWarnings();
  /** Whether the app says which rows match. */
  private readonly saysMatches: boolean;
  private readonly read: ReadTree<T>;
  private readonly requests: ContentRequests<T, ContentKey>;

  constructor(
    reader: BlockReader<T, ContentKey>,
    private readonly host: ContentsHost,
    { childCount, matches }: Pick<TreeRowFacts<T>, 'childCount'> & Partial<TreeRowFacts<T>>,
  ) {
    this.saysMatches = matches !== undefined;
    const size = host.pageSize;
    this.read = new ReadTree<T>({
      keyOf: (row) => this.owner.rowKey(row),
      parentOf: (row) => this.owner.parentOf(row) ?? null,
      childCount,
      matches: matches ?? (() => true),
      warn: (about) => this.warnings.warn(about),
    });
    this.requests = new ContentRequests<T, ContentKey>(size, {
      read: (key, page, handler) =>
        reader.read({ view: this.view!, content: key, page, size }, handler),
      onRead: (key, last, came) => this.onRead(key, last, came),
      onFailed: (key, content, reason) => this.onFailed(key, content, reason),
    });
    this.pending = this.requests.pending;
  }

  isFor(): boolean {
    return true;
  }

  start(view: RemoteView, top: TopEntries<T>): void {
    this.drop();
    this.show(view, top);
  }

  startAgain(view: RemoteView, top: TopEntries<T>): void {
    this.requests.forgetAll();
    this.read.age();
    this.show(view, top);
  }

  show(view: RemoteView, top: TopEntries<T>): void {
    this.view = view;
    if (!this.saysMatches && isFiltered(view)) {
      this.warnings.warn('noMatches');
    }
    const taken = this.read.show(top);
    this.publish();
    this.askAgain((key) => taken.has(key));
    this.tellNews();
  }

  clear(): void {
    this.drop();
    this.tree.set(null);
  }

  forgetElsewhere(): void {
    this.read.forgetElsewhere();
    this.forgetGone();
  }

  ask(key: ContentKey): void {
    const content = this.view && this.read.contentToRead(key);
    if (content) {
      this.requests.ask(key, content);
    }
  }

  giveUp(key: ContentKey): void {
    this.requests.giveUp((pending) => this.read.isIn(pending, key));
  }

  giveUpAll(): void {
    this.requests.giveUp(() => true);
  }

  change(change: (rows: readonly T[]) => readonly T[]): readonly T[] | null {
    const before = untracked(this.rows) ?? [];
    const after = change(before);
    if (after === before) {
      return null;
    }
    const left = this.read.change(after);
    this.publish();
    this.tellNews();
    // An answer read before the change would undo it.
    this.askAgain(() => true);
    return left;
  }

  private get owner(): RemoteOwner {
    return this.host.owner();
  }

  private onRead(
    key: ContentKey,
    { total }: RemoteBlock<T>,
    came: readonly RemoteEntry<T>[],
  ): void {
    const taken = this.read.add(key, came as readonly T[], total);
    this.publish();
    this.readOnWithout(taken);
    this.tellNews();
    this.owner.contentRead(key);
  }

  /** Rows went to another parent: the blocks after them moved up, also one that is under way. */
  private readOnWithout(taken: LeftRows): void {
    const fromTop = taken.get(null);
    if (fromTop) {
      this.host.leaveTop(fromTop);
    }
    this.askAgain((key) => taken.has(key));
  }

  private askAgain(isMeant: (key: ContentKey) => boolean): void {
    const underWay = this.requests.underWay().filter(isMeant);
    this.requests.giveUp(isMeant);
    underWay.forEach((key) => this.ask(key));
  }

  private onFailed(key: ContentKey, content: ReadContent<T>, reason: unknown): void {
    if (content.isOld && content.hasEnded) {
      // A row at the end of the old ones says so, and asks again.
      content.hasEnded = false;
      this.publish();
    }
    this.owner.contentFailed(key, reason);
  }

  private tellNews(): void {
    const news = this.read.takeNews();
    if (news.length > 0) {
      this.owner.rowsCame(news);
    }
  }

  private drop(): void {
    this.requests.forgetAll();
    this.read.start();
    this.view = null;
  }

  private publish(): void {
    this.forgetGone();
    this.tree.set(this.read.toSent());
  }

  /** Contents that are no more need nothing, and what failed for them says nothing. */
  private forgetGone(): void {
    this.requests.forget((key) => !this.read.hasContent(key));
  }
}
