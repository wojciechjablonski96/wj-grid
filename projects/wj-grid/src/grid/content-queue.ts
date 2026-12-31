import {
  type Signal,
  afterRenderEffect,
  computed,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import type { LoadedContent } from '../core/contracts/content-loads-port';
import type { RemotePort } from '../core/contracts/remote-port';
import type { ContentKey } from '../core/logic/content-key';

/** A content that a server has more of, or has newer, and the data rows that show it. */
export interface ContentToRead {
  readonly key: ContentKey;
  readonly first: number;
  readonly last: number;
  /**
   * In a grid as tall as its rows it is asked for with its button only: every block makes the grid
   * taller, and all of it is in view.
   */
  readonly waitsForButton: boolean;
}

/** What a server gives block by block: what is in its groups, or under the rows of its tree. */
export interface ServerContents {
  /** Those in open ones that are not all here, or old, the topmost first. */
  readonly toRead: Signal<readonly ContentToRead[]>;
  /** What is known of one; `null` when what it is inside of is not here. */
  contentAt(key: ContentKey): LoadedContent | null;
}

/** What {@link ContentQueue} reads. */
export interface ContentQueueInputs {
  /** The port that serves the grid; `null` without one. */
  readonly port: Signal<Pick<RemotePort, 'answered' | 'ask' | 'pending' | 'status'> | null>;
  /** What to read, the topmost first. */
  readonly toRead: () => readonly ContentToRead[];
  /** Whether one of these data rows is in view, or less than one height of the grid below. */
  readonly isInReach: (first: number, last: number) => boolean;
  /** The grid is as tall as its rows, so all of them are in view, whatever comes. */
  readonly isAsTallAsRows: () => boolean;
}

/**
 * Asks a server for the contents in view that are open and not all here, or old (#785, D4, D8), one
 * request at a time, the topmost first.
 */
export class ContentQueue {
  /** The content asked for last. */
  private readonly asked = signal<ContentKey | null>(null);

  /** A request of this queue is on its way. */
  readonly isBusy = computed(() => {
    const key = this.asked();
    return key !== null && this.inputs.port()?.pending().get(key) === 'loading';
  });

  /** A request failed and none came through since: a server that is down is asked once only. */
  private readonly isPaused = linkedSignal({
    source: () => {
      const port = this.inputs.port();
      return { port, status: port?.status(), view: port?.answered() };
    },
    computation: () => false,
  });

  /** What to read now, the topmost first. */
  private readonly wanted = computed<readonly ContentToRead[]>(() => {
    const port = this.inputs.port();
    if (port?.status() !== 'ready' || this.isPaused() || this.isBusy()) {
      return [];
    }
    const pending = port.pending();
    return this.inputs
      .toRead()
      .filter(({ key }) => !pending.has(key))
      .filter(({ first, last }) => this.inputs.isInReach(first, last));
  });

  constructor(private readonly inputs: ContentQueueInputs) {}

  /** Registers the effect; called once, in the constructor of the grid. */
  start(): void {
    // After the render, when the rows of the last answer have their place.
    afterRenderEffect(() => {
      const next = this.next();
      if (next) {
        untracked(() => this.ask(next.key));
      }
    });
  }

  /** The server answered for some content, whoever asked. */
  resume(): void {
    this.isPaused.set(false);
  }

  pause(): void {
    this.isPaused.set(true);
  }

  private next(): ContentToRead | undefined {
    const wanted = this.wanted();
    if (wanted.length === 0 || !this.inputs.isAsTallAsRows()) {
      return wanted[0];
    }
    return wanted.find(({ waitsForButton }) => !waitsForButton);
  }

  private ask(key: ContentKey): void {
    this.asked.set(key);
    this.inputs.port()?.ask(key);
  }
}
