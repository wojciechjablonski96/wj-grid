import type { ErrorHandler, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { GroupRow } from '../logic/group-rows';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { RemotePort } from './remote-port';

/** The groups of a server, as `GroupLoads` reads them. */
export interface ServerGroupReads<T> {
  /** Whether a group has groups in it, not rows. */
  hasGroups(group: GroupRow<T>): boolean;
  /** Whether a block of a group is here, and not from before a reload. */
  isRead(group: GroupRow<T>): boolean;
  /** How many groups or rows are here directly in a group. */
  loadedIn(group: GroupRow<T>): number;
  /** How many there are; `undefined` when nobody knows. */
  sizeOf(group: GroupRow<T>): number | undefined;
}

/** What `GroupLoads` reads of the grid and calls (ADR-0007, #785). */
export interface GroupLoadsPort<T> {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly errorHandler: Pick<ErrorHandler, 'handleError'>;
  /** The port that serves the grid; `null` without one. */
  readonly remote: Signal<Pick<
    RemotePort,
    'ask' | 'giveUp' | 'isAdding' | 'pageSize' | 'pending' | 'status'
  > | null>;
  readonly groups: ServerGroupReads<T>;
  /** The group with this path; `null` when it is not there. */
  groupAt(path: string): GroupRow<T> | null;
  /** Whether a group is open, and so is every group around it. */
  isShownOpen(group: GroupRow<T>): boolean;
  /** Runs once the grid has rendered the rows that came. */
  afterRender(run: () => void): void;
}
