import { type Signal, signal, untracked } from '@angular/core';
import type { PendingContent } from '../contracts/remote-port';
import type { ListPart, LoadedList } from './loaded-list';
import type { BlockHandler, RemoteBlock, RemoteEntry } from './remote-reader';
import type { ContentKey } from '../logic/content-key';

/** What was read of a content. */
export interface ReadContent<T> {
  readonly list: LoadedList<RemoteEntry<T>>;
  /** Of a group with groups in it those, else rows. */
  entries: readonly RemoteEntry<T>[];
  total: number | undefined;
  hasEnded: boolean;
  /** It is from before a reload: it is shown until it is read again (#785, D8). */
  isOld: boolean;
}

/** What {@link ContentRequests} asks, and tells. */
export interface ContentRequestsOwner<T, K> {
  /** Reads one block of a content. Returns the call that gives it up. */
  read(key: K, page: number, handler: BlockHandler<T>): () => void;
  /** Blocks came: `last` is the last of them, `came` what is new in all of them. */
  onRead(key: K, last: RemoteBlock<T>, came: readonly RemoteEntry<T>[]): void;
  onFailed(key: K, content: ReadContent<T>, reason: unknown): void;
}

/** A request under way. */
interface ContentRequest {
  giveUp: () => void;
}

/** The requests for the blocks of contents, one at a time for each of them (#785, D4). */
export class ContentRequests<T, K extends ContentKey> {
  private readonly states = signal<ReadonlyMap<K, PendingContent>>(new Map());
  /** The contents whose next block is under way or failed. */
  readonly pending: Signal<ReadonlyMap<K, PendingContent>> = this.states.asReadonly();

  private readonly requests = new Map<K, ContentRequest>();

  constructor(
    /** How many entries a block has. */
    private readonly size: number,
    private readonly owner: ContentRequestsOwner<T, K>,
  ) {}

  /** Asks for the next block of a content, unless it is under way or there is none. */
  ask(key: K, content: ReadContent<T>): void {
    const { list, entries, isOld, hasEnded } = content;
    if (this.requests.has(key) || (hasEnded && !isOld)) {
      return;
    }
    if (isOld) {
      const pages = Math.max(list.pages, 1);
      this.read(key, content, list.startAgain(this.size, pages, entries.length), 0);
    } else {
      this.read(key, content, list.goOn(entries, this.size, list.pages + 1), entries.length);
    }
  }

  underWay(): readonly K[] {
    return [...this.requests.keys()];
  }

  giveUp(isMeant: (key: K) => boolean): void {
    for (const [key, request] of [...this.requests]) {
      if (isMeant(key)) {
        this.requests.delete(key);
        this.setState(key, null);
        request.giveUp();
      }
    }
  }

  /** Gives up what is under way for contents that are no more, and forgets what failed for them. */
  forget(isGone: (key: K) => boolean): void {
    this.giveUp(isGone);
    const states = untracked(this.states);
    if ([...states.keys()].some(isGone)) {
      this.states.set(new Map([...states].filter(([key]) => !isGone(key))));
    }
  }

  /** Gives up everything, and forgets what failed: it is worth another try. */
  forgetAll(): void {
    this.forget(() => true);
  }

  /** Reads until `part` can be shown; its first `before` entries were there. */
  private read(
    key: K,
    content: ReadContent<T>,
    part: ListPart<RemoteEntry<T>>,
    before: number,
  ): void {
    const request: ContentRequest = { giveUp: () => undefined };
    this.requests.set(key, request);
    this.setState(key, 'loading');
    // An answer may come at once: then another request may have taken the place of this one.
    request.giveUp = this.owner.read(key, part.nextPage, {
      next: (block) => {
        const step = content.list.add(part, block);
        if (!step.isComplete) {
          this.read(key, content, step.part, before);
          return;
        }
        content.hasEnded = step.hasEnded;
        this.end(key, null);
        this.owner.onRead(key, block, step.part.entries.slice(before));
      },
      error: (reason) => {
        this.end(key, 'failed');
        this.owner.onFailed(key, content, reason);
      },
    });
  }

  private end(key: K, state: PendingContent | null): void {
    this.requests.delete(key);
    this.setState(key, state);
  }

  private setState(key: K, state: PendingContent | null): void {
    this.states.update((before) => {
      const states = new Map(before);
      if (state === null) {
        states.delete(key);
      } else {
        states.set(key, state);
      }
      return states;
    });
  }
}
