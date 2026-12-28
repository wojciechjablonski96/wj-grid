import { untracked } from '@angular/core';
import type { GroupLoadsPort } from '../../core/contracts/group-loads-port';
import type { GroupRow } from '../../core/logic/group-rows';

/** A load is announced only when it takes longer than this, in ms. */
const LOADING_ANNOUNCE_DELAY = 500;

/** A load that the user waits for. */
interface AwaitedLoad {
  readonly timer: ReturnType<typeof setTimeout>;
  /** Whether what comes is announced. */
  saysLoaded: boolean;
}

/** What the row for the rest of a group shows (#785, D5). */
export interface GapFace {
  /** What goes on; `null` while the row only waits to be pressed. */
  readonly text: string | null;
  /** What pressing it does; `null` while it does nothing. */
  readonly button: string | null;
}

/**
 * The content of the groups of a server that the user asks for, by opening a group or by pressing
 * the row for the rest of one, and what is said of it (#785, D4, D5).
 */
export class GroupLoads<T> {
  private readonly awaited = new Map<string, AwaitedLoad>();

  constructor(private readonly port: GroupLoadsPort<T>) {}

  /** The user opened a group: its first rows are asked for at once, those that are old again. */
  open(group: GroupRow<T>): void {
    const isFailed = this.port.remote()?.pending().get(group.key.path) === 'failed';
    if (isFailed || !this.port.groups.isRead(group)) {
      this.ask(group, false);
    }
  }

  /** The user pressed the row for the rest of a group. */
  more(group: GroupRow<T>): void {
    this.ask(group, true);
  }

  faceOf(group: GroupRow<T>): GapFace {
    const texts = this.port.intl.texts();
    const hasGroups = this.port.groups.hasGroups(group);
    if (this.isUnderWay(group)) {
      return { text: hasGroups ? texts.moreGroupsLoading : texts.moreRowsLoading, button: null };
    }
    if (this.port.remote()?.pending().get(group.key.path) === 'failed') {
      return { text: this.failedText(group), button: texts.retry };
    }
    return { text: null, button: this.moreText(group) };
  }

  /** A block of a group came. */
  onRead(path: string): void {
    if (this.forget(path)?.saysLoaded) {
      this.port.afterRender(() => this.sayLoaded(path));
    }
  }

  onFailed(path: string, reason: unknown): void {
    this.forget(path);
    this.port.errorHandler.handleError(reason);
    const group = this.port.groupAt(path);
    if (group !== null) {
      this.port.announcer.announce(this.failedText(group));
    }
  }

  /** Gives up what is loading for groups that are closed now: call it in an effect. */
  follow(): void {
    const remote = this.port.remote();
    const pending = remote?.pending();
    if (pending?.size) {
      const closed = [...pending.keys()].filter((path) => this.isClosed(path));
      untracked(() => closed.forEach((path) => remote?.giveUp(path)));
    }
    // A new question gives up requests too.
    const isLoading = (path: string): boolean => remote?.pending().get(path) === 'loading';
    untracked(() =>
      [...this.awaited.keys()]
        .filter((path) => !isLoading(path))
        .forEach((path) => this.forget(path)),
    );
  }

  /** The grid goes. */
  stop(): void {
    [...this.awaited.keys()].forEach((path) => this.forget(path));
  }

  private ask(group: GroupRow<T>, saysLoaded: boolean): void {
    const { path } = group.key;
    const remote = this.port.remote();
    if (remote === null || this.isUnderWay(group)) {
      return;
    }
    const timer = setTimeout(() => this.sayLoading(path), LOADING_ANNOUNCE_DELAY);
    this.awaited.set(path, { timer, saysLoaded });
    remote.ask(path);
  }

  /** Rows of the group are on their way, or a new question that takes the place of all groups. */
  private isUnderWay(group: GroupRow<T>): boolean {
    const remote = this.port.remote();
    const isReplaced = remote?.status() === 'loading' && !remote.isAdding();
    return isReplaced || remote?.pending().get(group.key.path) === 'loading';
  }

  private isClosed(path: string): boolean {
    const group = this.port.groupAt(path);
    return group !== null && !this.port.isShownOpen(group);
  }

  private forget(path: string): AwaitedLoad | undefined {
    const load = this.awaited.get(path);
    clearTimeout(load?.timer);
    this.awaited.delete(path);
    return load;
  }

  private moreText(group: GroupRow<T>): string {
    const { groups, intl, remote } = this.port;
    const texts = intl.texts();
    const size = groups.sizeOf(group);
    if (size === undefined) {
      return texts.showMoreOfGroup;
    }
    return texts.showMore(Math.min(size - groups.loadedIn(group), remote()?.pageSize ?? Infinity));
  }

  private failedText(group: GroupRow<T>): string {
    const texts = this.port.intl.texts();
    return this.port.groups.hasGroups(group) ? texts.moreGroupsFailed : texts.moreRowsFailed;
  }

  private sayLoading(path: string): void {
    const group = this.port.groupAt(path);
    const load = this.awaited.get(path);
    if (group !== null && load) {
      load.saysLoaded = true;
      this.port.announcer.announce(this.faceOf(group).text ?? '');
    }
  }

  private sayLoaded(path: string): void {
    const group = this.port.groupAt(path);
    if (group === null || !this.port.isShownOpen(group)) {
      return;
    }
    const { groupsLoaded, rowsLoaded } = this.port.intl.texts();
    const { groups, announcer } = this.port;
    const say = groups.hasGroups(group) ? groupsLoaded : rowsLoaded;
    announcer.announce(say(groups.loadedIn(group), groups.sizeOf(group) ?? null));
  }
}
