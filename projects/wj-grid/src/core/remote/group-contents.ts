import { isDevMode, signal, untracked } from '@angular/core';
import type { PendingContent, RemoteOwner, RemoteView } from '../contracts/remote-port';
import { type SentGroup, type SentGroups, pathsAround } from '../logic/place-in-groups';
import type { WjGridGroupStep } from '../model/wj-grid-remote';
import type { ListPart } from './loaded-list';
import { type OutermostGroups, type ReadContent, ReadGroups } from './read-groups';
import type { BlockRequest, RemoteBlock, RemoteEntry, RemoteReader } from './remote-reader';

/** A request under way. */
interface ContentRequest {
  giveUp: () => void;
}

const NONE_PENDING: ReadonlyMap<string, PendingContent> = new Map();

/** Reads the content of the groups that a server sent, block by block (#785, D4). */
export class GroupContents<T> {
  /** The groups with what was read of them; `null` while the rows shown are not grouped. */
  readonly sent = signal<SentGroups | null>(null);
  readonly pending = signal(NONE_PENDING);
  /** The loaded rows of the groups shown, in their order. */
  readonly rows = signal<readonly T[]>([]);

  /** What the groups answer. */
  private view: RemoteView | null = null;
  private groups = this.noGroups([]);
  private readonly requests = new Map<string, ContentRequest>();
  private hasWarned = false;

  constructor(
    private readonly reader: Pick<RemoteReader<T, unknown>, 'read'>,
    /** How many entries a block has. */
    private readonly size: number,
    private readonly owner: () => RemoteOwner,
  ) {}

  /** The outermost groups that answer a new question, instead of all those before. */
  start(view: RemoteView, outermost: OutermostGroups): void {
    this.drop();
    this.groups = this.noGroups(view.groupBy);
    this.show(view, outermost);
  }

  /** The outermost groups were read again: the content of those still there is old (#785, D8). */
  startAgain(view: RemoteView, outermost: OutermostGroups): void {
    this.giveUpAll();
    // What failed before is worth another try.
    this.pending.set(NONE_PENDING);
    this.groups.age();
    this.show(view, outermost);
  }

  /** More of the outermost groups of the same question are there, or other ones. */
  show(view: RemoteView, outermost: OutermostGroups): void {
    this.view = view;
    this.groups.show(outermost);
    this.publish();
  }

  /** The rows shown are not grouped. */
  clear(): void {
    this.drop();
    this.sent.set(null);
    this.rows.set([]);
  }

  /** The pages that are not shown are kept no more, nor is what is in their groups. */
  forgetElsewhere(): void {
    this.groups.forgetElsewhere();
    this.forgetGone();
  }

  /** Asks for the next block of a group, unless it is under way or there is none. */
  ask(path: string): void {
    const content = this.groups.contentOf(path);
    const { list, entries, isOld, hasEnded } = content;
    if (this.view === null || this.requests.has(path) || (hasEnded && !isOld)) {
      return;
    }
    if (isOld) {
      const pages = Math.max(list.pages, 1);
      this.read(path, content, list.startAgain(this.size, pages, entries.length), 0);
    } else {
      this.read(path, content, list.goOn(entries, this.size, list.pages + 1), entries.length);
    }
  }

  giveUp(path: string): void {
    this.giveUpThose((pending) => pathsAround(pending).includes(path));
  }

  giveUpAll(): void {
    this.giveUpThose(() => true);
  }

  /**
   * The app changes the loaded rows. Returns the outermost groups that are left; `null` when it
   * changed nothing.
   */
  change(change: (rows: readonly T[]) => readonly T[]): readonly SentGroup[] | null {
    const before = untracked(this.rows);
    const after = change(before);
    if (after === before) {
      return null;
    }
    const left = this.groups.change(before, after);
    this.publish();
    // An answer read before the change would undo it.
    const underWay = [...this.requests.keys()];
    this.giveUpAll();
    underWay.forEach((path) => this.ask(path));
    return left;
  }

  /** Reads until `part` can be shown; its first `before` entries were there. */
  private read(
    path: string,
    content: ReadContent<T>,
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
        this.onBlock(path, sent, step.part.entries.slice(before));
      },
      error: (reason) => this.onFailure(path, content, reason),
    });
  }

  private onBlock(path: string, { total }: RemoteBlock<T>, came: readonly RemoteEntry<T>[]): void {
    this.requests.delete(path);
    this.setPending(path, null);
    const isInnermost = this.groups.isInnermost(path);
    const own = isInnermost ? this.withoutThoseAtHome(came as readonly T[], path) : came;
    this.groups.add(path, own, total);
    this.publish();
    this.owner().contentRead(path);
  }

  private onFailure(path: string, content: ReadContent<T>, reason: unknown): void {
    this.requests.delete(path);
    this.setPending(path, 'failed');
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

  private giveUpThose(isMeant: (path: string) => boolean): void {
    for (const [path, request] of [...this.requests]) {
      if (isMeant(path)) {
        this.requests.delete(path);
        this.setPending(path, null);
        request.giveUp();
      }
    }
  }

  /** Groups that are no more need nothing, and what failed for them says nothing. */
  private forgetGone(): void {
    const isGone = (path: string): boolean => !this.groups.has(path);
    this.giveUpThose(isGone);
    const pending = untracked(this.pending);
    if ([...pending.keys()].some(isGone)) {
      this.pending.set(new Map([...pending].filter(([path]) => !isGone(path))));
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
    this.groups = this.noGroups([]);
    this.view = null;
  }

  private publish(): void {
    this.forgetGone();
    this.sent.set(this.groups.toSent());
    this.rows.set(this.groups.rowsInOrder());
  }

  private noGroups(groupBy: readonly string[]): ReadGroups<T> {
    return new ReadGroups<T>(groupBy, () => this.owner());
  }
}

function stepsOf(path: string): readonly WjGridGroupStep[] {
  const steps = JSON.parse(path) as readonly [string, string | null][];
  return steps.map(([columnId, key]) => ({ columnId, key }));
}
