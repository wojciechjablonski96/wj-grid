/** What is read of a list so far, and the block that comes next. */
export interface ListPart<T> {
  readonly entries: readonly T[];
  readonly nextPage: number;
  /** How many entries a block has. */
  readonly size: number;
  /** How many blocks to read at least. */
  readonly minPages: number;
  /** How many entries to read at least: a reload gives back those shown. */
  readonly minEntries: number;
  /** How many entries the last blocks sent that are all in the list already. */
  readonly entriesAgain: number;
}

/** The answer to the next block of a part. */
export interface SentBlock<T> {
  readonly entries: readonly T[];
  readonly total: number | undefined;
}

/** A part with one more block. */
export interface ListStep<T> {
  readonly part: ListPart<T>;
  /** Whether nothing comes after it. */
  readonly hasEnded: boolean;
  /** Whether the part can be shown; if not, its next block is needed too. */
  readonly isComplete: boolean;
}

/** A block of a list, by its place. */
interface PlacedBlock<T> {
  readonly page: number;
  readonly entries: readonly T[];
}

/**
 * A list that a server sends in blocks (#283, D6): which block comes next, which entries came
 * already, and where the list ends. The entries shown are kept by who shows them.
 */
export class LoadedList<T> {
  /** How many blocks the list shown has. */
  private shownPages = 0;
  /** How many of the server's first entries the list has for sure: the next block starts there. */
  private entriesRead = 0;
  /** The last block that the server sent, while its entries are where they were. */
  private lastSent: PlacedBlock<T> | null = null;

  /** @param keyOf tells one entry from another; an entry without a key is its own. */
  constructor(private readonly keyOf: (entry: T) => unknown) {}

  get pages(): number {
    return this.shownPages;
  }

  /** The list shown, which goes on until it has `minPages` blocks. */
  goOn(shown: readonly T[], size: number, minPages: number): ListPart<T> {
    const nextPage = Math.floor(this.entriesRead / size);
    return { entries: shown, nextPage, size, minPages, minEntries: 0, entriesAgain: 0 };
  }

  /** The list from its first block. */
  startAgain(size: number, minPages: number, minEntries: number): ListPart<T> {
    this.lastSent = null;
    return { entries: [], nextPage: 0, size, minPages, minEntries, entriesAgain: 0 };
  }

  /** Adds the block that `part` waits for. A complete part becomes the list shown. */
  add(part: ListPart<T>, { entries, total }: SentBlock<T>): ListStep<T> {
    const { size, minPages, minEntries } = part;
    const added = this.withoutThoseIn(part.entries, entries);
    const pages = part.nextPage + 1;
    const grown: ListPart<T> = {
      ...part,
      entries: [...part.entries, ...added],
      nextPage: pages,
      entriesAgain: added.length === 0 ? part.entriesAgain + entries.length : 0,
    };
    const isRepeated = this.isSentAgain({ page: part.nextPage, entries }, grown);
    const entriesRead = pages * size;
    const hasEnded = entries.length < size || isRepeated || entriesRead >= (total ?? Infinity);
    const isShort = pages < minPages || grown.entries.length < minEntries;
    const isComplete = hasEnded || (added.length > 0 && !isShort);
    if (isComplete) {
      this.shownPages = Math.min(pages, minPages);
      this.entriesRead = entriesRead;
    }
    return { part: grown, hasEnded, isComplete };
  }

  /** The first `pages` blocks of the list shown, which it has from now on. */
  shorten(shown: readonly T[], size: number, pages: number): readonly T[] {
    const entries = shown.slice(0, pages * size);
    this.shownPages = pages;
    this.forgetRead(shown.length - entries.length);
    this.entriesRead = Math.min(this.entriesRead, entries.length);
    return entries;
  }

  /** The app changed the list: those after a removed one move up on the server (#739). */
  change(before: readonly T[], after: readonly T[]): void {
    this.lastSent = null;
    const removed = this.withoutThoseIn(after, before);
    this.forgetRead(removed.filter((entry) => this.hasKey(entry)).length);
  }

  /** Counts entries that left the list out of those read. */
  private forgetRead(count: number): void {
    this.entriesRead = Math.max(this.entriesRead - count, 0);
  }

  /** Whether the server repeats itself, which it may do for ever; remembers the block. */
  private isSentAgain(sent: PlacedBlock<T>, grown: ListPart<T>): boolean {
    const last = this.lastSent;
    this.lastSent = sent;
    const isLastAgain =
      last !== null &&
      last.page !== sent.page &&
      this.withoutThoseIn(last.entries, sent.entries).length === 0;
    // More entries again than the list has: the server started over.
    return isLastAgain || grown.entriesAgain > grown.entries.length;
  }

  /** Whether an entry has a key. Without one it is new when it is read again. */
  private hasKey(entry: T): boolean {
    return typeof entry !== 'object' || this.keyOf(entry) !== entry;
  }

  /** Blocks by number shift when an entry comes in on the server: some come twice. */
  private withoutThoseIn(before: readonly T[], entries: readonly T[]): readonly T[] {
    const keys = new Set(before.map((entry) => this.keyOf(entry)));
    return entries.filter((entry) => !keys.has(this.keyOf(entry)));
  }
}
