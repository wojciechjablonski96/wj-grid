import { untracked } from '@angular/core';
import type { ContentLoadsPort, LoadedContent } from '../../core/contracts/content-loads-port';
import type { ContentKey } from '../../core/logic/content-key';

/** A load is announced only when it takes longer than this, in ms. */
const LOADING_ANNOUNCE_DELAY = 500;

/** A load that the user waits for. */
interface AwaitedLoad {
  readonly timer: ReturnType<typeof setTimeout>;
  /** Whether what comes is announced. */
  saysLoaded: boolean;
}

/** What the row for the rest of a content shows (#785, D5). */
export interface GapFace {
  /** What goes on; `null` while the row only waits to be pressed. */
  readonly text: string | null;
  /** What pressing it does; `null` while it does nothing. */
  readonly button: string | null;
}

/**
 * The contents of a server that the user asks for, by opening a group or by pressing the row for
 * the rest of one, and what is said of them (#785, D4, D5).
 */
export class ContentLoads {
  private readonly awaited = new Map<ContentKey, AwaitedLoad>();

  constructor(private readonly port: ContentLoadsPort) {}

  /** The user opened a content: its first rows are asked for at once, those that are old again. */
  open(key: ContentKey): void {
    if (this.hasToRead(key)) {
      this.ask(key, false);
    }
  }

  /** The same when nobody knows how many it has: says how many are here, now or as they come. */
  openUncounted(key: ContentKey): void {
    if (this.hasToRead(key)) {
      this.ask(key, true);
    } else {
      this.sayLoaded(key);
    }
  }

  /** The user pressed the row for the rest of a content. */
  more(key: ContentKey): void {
    this.ask(key, true);
  }

  faceOf(key: ContentKey): GapFace {
    const content = this.port.contentAt(key);
    if (content === null) {
      return { text: null, button: null };
    }
    const texts = this.port.intl.texts();
    if (this.isUnderWay(key)) {
      const text = content.hasGroups ? texts.moreGroupsLoading : texts.moreRowsLoading;
      return { text, button: null };
    }
    if (this.hasFailed(key)) {
      return { text: this.failedText(content), button: texts.retry };
    }
    return { text: null, button: this.moreText(content) };
  }

  /** A block of a content came. */
  onRead(key: ContentKey): void {
    const load = this.forget(key);
    // Its row says that something was in it, so that nothing is there is always news.
    if (load && (load.saysLoaded || this.emptyText(key) !== null)) {
      this.port.afterRender(() => this.sayLoaded(key));
    }
  }

  onFailed(key: ContentKey, reason: unknown): void {
    this.forget(key);
    this.port.errorHandler.handleError(reason);
    const content = this.port.contentAt(key);
    if (content !== null) {
      this.port.announcer.announce(this.failedText(content));
    }
  }

  /** Gives up what is loading for contents that are closed now: call it in an effect. */
  follow(): void {
    const remote = this.port.remote();
    const pending = remote?.pending();
    if (pending?.size) {
      const closed = [...pending.keys()].filter((key) => this.isClosed(key));
      untracked(() => closed.forEach((key) => remote?.giveUp(key)));
    }
    // A new question gives up requests too.
    const isLoading = (key: ContentKey): boolean => remote?.pending().get(key) === 'loading';
    untracked(() =>
      [...this.awaited.keys()].filter((key) => !isLoading(key)).forEach((key) => this.forget(key)),
    );
  }

  /** The grid goes. */
  stop(): void {
    [...this.awaited.keys()].forEach((key) => this.forget(key));
  }

  private hasToRead(key: ContentKey): boolean {
    return this.hasFailed(key) || !this.port.contentAt(key)?.isRead;
  }

  private ask(key: ContentKey, saysLoaded: boolean): void {
    const remote = this.port.remote();
    if (remote === null || this.isUnderWay(key)) {
      return;
    }
    const timer = setTimeout(() => this.sayLoading(key), LOADING_ANNOUNCE_DELAY);
    this.awaited.set(key, { timer, saysLoaded });
    remote.ask(key);
  }

  /** Rows of it are on their way, or a new question that takes the place of all contents. */
  private isUnderWay(key: ContentKey): boolean {
    const remote = this.port.remote();
    const isReplaced = remote?.status() === 'loading' && !remote.isAdding();
    return isReplaced || remote?.pending().get(key) === 'loading';
  }

  private hasFailed(key: ContentKey): boolean {
    return this.port.remote()?.pending().get(key) === 'failed';
  }

  private isClosed(key: ContentKey): boolean {
    return this.port.contentAt(key)?.isShownOpen === false;
  }

  /** What is said when nothing came; `null` when something did, or in a group. */
  private emptyText(key: ContentKey): string | null {
    const content = this.port.contentAt(key);
    const isEmpty = content?.size === 0 && content.loaded === 0;
    return isEmpty ? this.port.emptyTextOf(key) : null;
  }

  private forget(key: ContentKey): AwaitedLoad | undefined {
    const load = this.awaited.get(key);
    clearTimeout(load?.timer);
    this.awaited.delete(key);
    return load;
  }

  private moreText({ size, loaded }: LoadedContent): string {
    const texts = this.port.intl.texts();
    if (size === undefined) {
      return texts.showMoreOfGroup;
    }
    return texts.showMore(Math.min(size - loaded, this.port.remote()?.pageSize ?? Infinity));
  }

  private failedText({ hasGroups }: LoadedContent): string {
    const texts = this.port.intl.texts();
    return hasGroups ? texts.moreGroupsFailed : texts.moreRowsFailed;
  }

  private sayLoading(key: ContentKey): void {
    const load = this.awaited.get(key);
    if (this.port.contentAt(key) !== null && load) {
      load.saysLoaded = true;
      this.port.announcer.announce(this.faceOf(key).text ?? '');
    }
  }

  private sayLoaded(key: ContentKey): void {
    const content = this.port.contentAt(key);
    if (!content?.isShownOpen) {
      return;
    }
    const emptyText = this.emptyText(key);
    if (emptyText !== null) {
      this.port.announcer.announce(emptyText);
      return;
    }
    const { groupsLoaded, rowsLoaded } = this.port.intl.texts();
    const say = content.hasGroups ? groupsLoaded : rowsLoaded;
    this.port.announcer.announce(say(content.loaded, content.size ?? null));
  }
}
