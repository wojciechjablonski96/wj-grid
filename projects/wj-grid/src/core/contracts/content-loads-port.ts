import type { ErrorHandler, Signal } from '@angular/core';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { GridAnnouncer } from '../services/grid-announcer';
import type { RemotePort } from './remote-port';
import type { ContentKey } from '../logic/content-key';

/** What is known of a content that a server gives block by block. */
export interface LoadedContent {
  /** Whether it has groups, not rows. */
  readonly hasGroups: boolean;
  /** Whether a block of it is here, and not from before a reload. */
  readonly isRead: boolean;
  /** Whether it is open, and so is everything around it. */
  readonly isShownOpen: boolean;
  /** How many groups or rows are here directly in it. */
  readonly loaded: number;
  /** How many there are; `undefined` when nobody knows. */
  readonly size: number | undefined;
}

/** What `ContentLoads` reads of the grid and calls (ADR-0007, #785). */
export interface ContentLoadsPort {
  readonly intl: Pick<WjGridIntl, 'texts'>;
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly errorHandler: Pick<ErrorHandler, 'handleError'>;
  /** The port that serves the grid; `null` without one. */
  readonly remote: Signal<Pick<
    RemotePort,
    'ask' | 'giveUp' | 'isAdding' | 'pageSize' | 'pending' | 'status'
  > | null>;
  /** The content with this key; `null` when what it is inside of is not there. */
  contentAt(key: ContentKey): LoadedContent | null;
  /** What is said of a content that came empty; `null` for one that never does (#885, D11). */
  emptyTextOf(key: ContentKey): string | null;
  /** Runs once the grid has rendered the rows that came. */
  afterRender(run: () => void): void;
}
