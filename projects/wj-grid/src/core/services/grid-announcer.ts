import { type WritableSignal, signal } from '@angular/core';

/** Appended to an announcement that repeats the previous one, so it is read again. */
const NO_BREAK_SPACE = String.fromCodePoint(0xa0);
/** The delay of a width announcement after the last step, and of a pointer entry, in ms. */
const ANNOUNCE_DELAY = 300;

/** A live region elsewhere that says what the grid says while focus is near it (#292). */
export interface AnnouncerVoice {
  readonly announcement: WritableSignal<string>;
  hasFocus(): boolean;
}

/**
 * The grid's polite live region for sorts, resizes and column moves: what it
 * reads, and the one pending delayed announcement.
 */
export class GridAnnouncer {
  /** The last sort or resize announced, read by the live region; never cleared. */
  readonly announcement = signal('');

  private readonly voices = new Set<AnnouncerVoice>();

  /** A pending width or entry announcement. */
  private announceTimer: ReturnType<typeof setTimeout> | undefined;
  private waiting: (() => string) | null = null;

  /** Until the returned call, what is said while `voice` has the focus is said there. */
  speakThrough(voice: AnnouncerVoice): () => void {
    this.voices.add(voice);
    return () => this.voices.delete(voice);
  }

  /** Writes the live region. */
  announce(text: string): void {
    this.cancel();
    // The same words twice in a row would not be read again: a trailing no-break space toggles.
    const voice = [...this.voices].find((one) => one.hasFocus()) ?? this;
    voice.announcement.update((previous) =>
      previous === text ? `${text}${NO_BREAK_SPACE}` : text,
    );
  }

  /** Writes the live region after a pause, replacing a pending announcement. */
  announceLater(text: () => string): void {
    this.cancel();
    this.waiting = text;
    this.announceTimer = setTimeout(() => this.announce(text()), ANNOUNCE_DELAY);
  }

  /** Writes the live region with what is pending before it, instead of dropping that. */
  announceAfterPending(text: string): void {
    const pending = this.waiting?.() ?? '';
    this.announce(pending === '' ? text : `${pending}. ${text}`);
  }

  /** Drops a pending announcement. */
  cancel(): void {
    clearTimeout(this.announceTimer);
    this.waiting = null;
  }
}
