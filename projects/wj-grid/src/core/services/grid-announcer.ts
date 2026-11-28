import { signal } from '@angular/core';

/** Appended to an announcement that repeats the previous one, so it is read again. */
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);
/** The delay of a width announcement after the last step, and of a pointer entry, in ms. */
const ANNOUNCE_DELAY = 300;

/**
 * The grid's polite live region for sorts, resizes and column moves (#260, #261, #262): what it
 * reads, and the one pending delayed announcement.
 */
export class GridAnnouncer {
  /** The last sort or resize announced, read by the live region; never cleared. */
  readonly announcement = signal('');

  /** A pending width or entry announcement. */
  private announceTimer: ReturnType<typeof setTimeout> | undefined;

  /** Writes the live region. */
  announce(text: string): void {
    this.cancel();
    // The same words twice in a row would not be read again: a trailing no-break space toggles.
    this.announcement.update((previous) => (previous === text ? `${text}${NO_BREAK_SPACE}` : text));
  }

  /** Writes the live region after a pause, replacing a pending announcement. */
  announceLater(text: () => string): void {
    this.cancel();
    this.announceTimer = setTimeout(() => this.announce(text()), ANNOUNCE_DELAY);
  }

  /** Drops a pending announcement. */
  cancel(): void {
    clearTimeout(this.announceTimer);
  }
}
