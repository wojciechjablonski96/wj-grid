import {
  type Signal,
  afterRenderEffect,
  computed,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import type { RemotePort } from '../core/contracts/remote-port';
import type { GroupGap } from '../core/logic/group-gap';
import type { RowGroups } from './row-groups';

/** What {@link GroupQueue} reads. */
export interface GroupQueueInputs<T> {
  /** The port that serves the grid; `null` without one. */
  readonly port: Signal<Pick<RemotePort, 'answered' | 'ask' | 'pending' | 'status'> | null>;
  readonly rowGroups: Pick<RowGroups<T>, 'gaps' | 'server'>;
  /** Whether a data row is in view, or less than one height of the grid below. */
  readonly isInReach: (index: number) => boolean;
  /** The grid is as tall as its rows, so all of them are in view, whatever comes. */
  readonly isAsTallAsRows: () => boolean;
}

/**
 * Asks a server for the groups in view that are open and not all here (#785, D4), one request at a
 * time, the topmost first.
 */
export class GroupQueue<T> {
  /** The path of the group asked for last. */
  private readonly asked = signal<string | null>(null);

  /** A request of this queue is on its way. */
  readonly isBusy = computed(() => {
    const path = this.asked();
    return path !== null && this.inputs.port()?.pending().get(path) === 'loading';
  });

  /** A request failed and none came through since: a server that is down is asked once only. */
  private readonly isPaused = linkedSignal({
    source: () => {
      const port = this.inputs.port();
      return { port, status: port?.status(), view: port?.answered() };
    },
    computation: () => false,
  });

  /** The rows to load, the topmost first. */
  private readonly wanted = computed<readonly GroupGap<T>[]>(() => {
    const port = this.inputs.port();
    if (port?.status() !== 'ready' || this.isPaused() || this.isBusy()) {
      return [];
    }
    const pending = port.pending();
    return this.inputs.rowGroups
      .gaps()
      .filter(({ gap, index }) => !pending.has(gap.group.key.path) && this.inputs.isInReach(index))
      .map(({ gap }) => gap);
  });

  constructor(private readonly inputs: GroupQueueInputs<T>) {}

  /** Registers the effect; called once, in the constructor of the grid. */
  start(): void {
    // After the render, when the rows of the last answer have their place.
    afterRenderEffect(() => {
      const next = this.next();
      if (next) {
        untracked(() => this.ask(next.group.key.path));
      }
    });
  }

  /** The server answered for some group, whoever asked. */
  resume(): void {
    this.isPaused.set(false);
  }

  pause(): void {
    this.isPaused.set(true);
  }

  private next(): GroupGap<T> | undefined {
    const wanted = this.wanted();
    if (wanted.length === 0 || !this.inputs.isAsTallAsRows()) {
      return wanted[0];
    }
    // Every block makes the grid taller, so the rest of a group waits for its button.
    const { server } = this.inputs.rowGroups;
    return wanted.find(({ group }) => !server.hasContent(group));
  }

  private ask(path: string): void {
    this.asked.set(path);
    this.inputs.port()?.ask(path);
  }
}
