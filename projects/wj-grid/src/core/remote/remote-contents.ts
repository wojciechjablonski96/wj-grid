import type { Signal } from '@angular/core';
import type { RemoteOwner, RemotePort, RemoteView } from '../contracts/remote-port';
import type { RemoteEntry } from './remote-reader';
import type { ContentKey } from '../logic/content-key';

/** What the pages of a server are made of: rows, or the outermost groups. */
export interface TopEntries<T> {
  readonly shown: {
    readonly entries: readonly RemoteEntry<T>[];
    /** How many blocks they came in. */
    readonly blocks: number;
    readonly total: number | undefined;
    readonly hasEnded: boolean;
  };
  /** Those of every page that is kept, whose content is too. */
  readonly kept: readonly RemoteEntry<T>[];
}

/** What the contents need of who holds the top entries. */
export interface ContentsHost {
  /** The grid; it changes when another one connects. */
  readonly owner: () => RemoteOwner;
  /** How many entries a block has. */
  readonly pageSize: number;
  /** An answer put these top rows under others (#885, D4). */
  readonly leaveTop: (keys: ReadonlySet<unknown>) => void;
}

/** What is inside the top entries of a server, read block by block (#785, #885). */
export interface RemoteContents<T> {
  readonly sent: RemotePort['groups'];
  readonly tree: RemotePort['tree'];
  readonly pending: RemotePort['pending'];
  /** The loaded rows, in their order; `null` while the top entries are all the rows there are. */
  readonly rows: Signal<readonly T[] | null>;
  /** Whether the top entries that answer this view have something inside. */
  isFor(view: RemoteView): boolean;
  /** The top entries that answer a new question, instead of all those before. */
  start(view: RemoteView, top: TopEntries<T>): void;
  /** The top entries were read again: what is inside those still there is old (#785, D8). */
  startAgain(view: RemoteView, top: TopEntries<T>): void;
  /** More of the top entries of the same question are there, or other ones. */
  show(view: RemoteView, top: TopEntries<T>): void;
  /** The top entries shown have nothing inside. */
  clear(): void;
  /** The pages that are not shown are kept no more, nor is what is inside their entries. */
  forgetElsewhere(): void;
  /** Asks for the next block of a content, unless it is under way or there is none. */
  ask(key: ContentKey): void;
  /** Gives up what is under way for a content and for those in it. */
  giveUp(key: ContentKey): void;
  giveUpAll(): void;
  /**
   * The app changes the loaded rows. Returns the top entries that are left; `null` when it changed
   * nothing.
   */
  change(change: (rows: readonly T[]) => readonly T[]): readonly RemoteEntry<T>[] | null;
}
