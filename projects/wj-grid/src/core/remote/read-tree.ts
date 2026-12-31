import type { TreeContent } from '../contracts/remote-port';
import type { ReadContent } from './content-requests';
import { LoadedList } from './loaded-list';
import type { TopEntries } from './remote-contents';
import type { RemoteEntry } from './remote-reader';
import { SentTree, type TreeRowFacts } from './sent-tree';
import { type PlacedRow, changedTree, rowsByParent } from './tree-change';
import type { TreeWarning } from './tree-warnings';

/** What {@link ReadTree} asks of the app's rows, and tells. */
export interface ReadTreeOwner<T> extends TreeRowFacts<T> {
  keyOf(row: T): unknown;
  /** The id of the parent that a row names; `null` for none. */
  parentOf(row: T): unknown;
  warn(about: TreeWarning): void;
}

/** The keys of the rows that an answer took from other parents, by the parent they had. */
export type LeftRows = ReadonlyMap<unknown, ReadonlySet<unknown>>;

/**
 * The rows of a tree that came for one question: what was read under each, and which row is where
 * (#885, D4 to D6). A row is under the parent it came for, until the app changes that.
 */
export class ReadTree<T> {
  /** The keys of the top rows shown, in their order. */
  private top: readonly unknown[] = [];
  /** Those of the top rows on pages that are kept, not shown. */
  private elsewhere: readonly unknown[] = [];
  private readonly rows = new Map<unknown, PlacedRow<T>>();
  private readonly contents = new Map<unknown, ReadContent<T>>();
  /** The parents that top rows named, for any question: they mean the top (D5). */
  private readonly topIds = new Set<unknown>();
  /** The last parent of each row that ever came (D13). */
  private readonly lastParents = new Map<unknown, unknown>();
  /** The rows that were not here, or have another parent, since they were last told. */
  private news = new Set<unknown>();
  /** The rows that are another object, until their contents were looked at. */
  private replaced = new Set<unknown>();

  constructor(private readonly owner: ReadTreeOwner<T>) {}

  /** Forgets the rows: another question is answered. */
  start(): void {
    this.top = [];
    this.elsewhere = [];
    this.rows.clear();
    this.contents.clear();
  }

  /** The top rows are there. Those that are no more go, with all below them. */
  show({ shown, kept }: TopEntries<T>): LeftRows {
    const rows = shown.entries as readonly T[];
    const top = new Set(this.keysOf(rows));
    const others = (kept as readonly T[]).filter((row) => !top.has(this.owner.keyOf(row)));
    const added = rows.filter((row) => this.rows.get(this.owner.keyOf(row))?.parent !== null);
    const before = [...this.top, ...this.elsewhere];
    const taken = this.place([...rows, ...others], null);
    this.top = [...top];
    this.elsewhere = this.keysOf(others);
    const left = new Set([...this.top, ...this.elsewhere]);
    this.drop(before.filter((key) => !left.has(key)));
    this.renew();
    this.lookAtParents(added);
    return taken;
  }

  /** The pages that are not shown are kept no more. */
  forgetElsewhere(): void {
    this.drop(this.elsewhere);
    this.elsewhere = [];
  }

  /** The rows are asked for again: what was read is old from now on. */
  age(): void {
    for (const [key, content] of [...this.contents]) {
      if (content.entries.length > 0) {
        content.isOld = true;
      } else {
        this.contents.delete(key);
      }
    }
  }

  hasContent(key: unknown): boolean {
    return this.contents.has(key);
  }

  /** What is read under a row, to read on; `null` when there is nothing to ask for. */
  contentToRead(key: unknown): ReadContent<T> | null {
    const placed = this.rows.get(key);
    if (!placed) {
      return null;
    }
    const content = this.contentOf(key);
    return content.isOld || !this.hasEnded(placed.row, content) ? content : null;
  }

  /** Whether a row is `around`, or below it. */
  isIn(key: unknown, around: unknown): boolean {
    let above = key;
    while (above !== around && this.rows.has(above)) {
      above = this.rows.get(above)!.parent;
    }
    return above === around;
  }

  /** Rows came for a parent: they go after those there, or take the place of old ones. */
  add(key: unknown, sent: readonly T[], total: number | undefined): LeftRows {
    const content = this.contentOf(key);
    const own = this.thoseFor(key, sent);
    const taken = this.place(own, key);
    const old = content.isOld ? this.keysOf(content.entries) : [];
    content.entries = content.isOld ? own : [...content.entries, ...own];
    content.total = total;
    content.isOld = false;
    // A server that sends only rows of other parents would do so for ever.
    content.hasEnded ||= own.length === 0;
    const left = new Set(this.keysOf(own));
    this.drop(old.filter((one) => !left.has(one)));
    this.renew();
    return taken;
  }

  /** The app changed the rows. Returns the top rows that are left. */
  change(after: readonly T[]): readonly T[] {
    const { rows, isCircular, hasLostRows } = changedTree(this.rows, after, {
      keyOf: (row) => this.owner.keyOf(row),
      parentOf: (row) => this.owner.parentOf(row),
      isTop: (id) => this.topIds.has(id),
    });
    if (isCircular) {
      this.owner.warn('circle');
    }
    if (hasLostRows) {
      this.owner.warn('parentNotHere');
    }
    const shares = rowsByParent(rows, this.rows);
    this.replaceRows(rows);
    this.noteParents(after);
    shares.forEach((_, parent) => parent !== null && this.contentOf(parent));
    this.contents.forEach((content, key) => changeEntries(content, shares.get(key) ?? []));
    this.renew();
    const top = shares.get(null) ?? [];
    this.top = this.keysOf(top);
    return top;
  }

  /**
   * The rows shown that were not here, or have another parent, since they were last told. Those of
   * a page that is not shown are told once it is.
   */
  takeNews(): readonly unknown[] {
    const top = new Set(this.top);
    const news = [...this.news].filter((key) => this.rows.has(key));
    const shown = news.filter((key) => top.has(this.outermostOf(key)));
    this.news = new Set(news);
    shown.forEach((key) => this.news.delete(key));
    return shown;
  }

  private outermostOf(key: unknown): unknown {
    let outermost = key;
    let above = this.rows.get(key)?.parent ?? null;
    while (above !== null) {
      outermost = above;
      above = this.rows.get(above)?.parent ?? null;
    }
    return outermost;
  }

  /** The rows shown, each before those below it, with what was read of them. */
  toSent(): SentTree<T> {
    const rows = new Map<unknown, PlacedRow<T>>();
    const contents = new Map<unknown, TreeContent>();
    const next = [...this.top].reverse();
    while (next.length > 0) {
      const key = next.pop();
      const placed = this.rows.get(key);
      if (placed && !rows.has(key)) {
        const content = this.contents.get(key) ?? this.emptyContent();
        const { entries, list, total, isOld } = content;
        const hasEnded = this.hasEnded(placed.row, content);
        rows.set(key, placed);
        const loaded = entries.length;
        contents.set(key, { loaded, blocks: list.pages, total, hasEnded, isOld });
        this.keysOf(entries)
          .reverse()
          .forEach((child) => next.push(child));
      }
    }
    return new SentTree(rows, contents, this.lastParents, this.owner);
  }

  private keysOf(entries: readonly RemoteEntry<T>[]): unknown[] {
    return (entries as readonly T[]).map((row) => this.owner.keyOf(row));
  }

  private contentOf(key: unknown): ReadContent<T> {
    const content = this.contents.get(key) ?? this.emptyContent();
    this.contents.set(key, content);
    return content;
  }

  private emptyContent(): ReadContent<T> {
    const list = new LoadedList<RemoteEntry<T>>((entry) => this.owner.keyOf(entry as T));
    return { list, entries: [], total: undefined, hasEnded: false, isOld: false };
  }

  /** Nothing is asked for a row of which the app says that nothing is below it (D2). */
  private hasEnded(row: T, { hasEnded, list }: ReadContent<T>): boolean {
    return hasEnded || (list.pages === 0 && !this.hasChildren(row));
  }

  private hasChildren(row: T): boolean {
    return Number(this.owner.childCount(row)) > 0;
  }

  /** The rows that may go under a parent, each once: not those of others, nor any it is below. */
  private thoseFor(parent: unknown, sent: readonly T[]): readonly T[] {
    const own = sent.filter((row) => this.owner.parentOf(row) === parent);
    if (own.length < sent.length) {
      this.owner.warn('otherParent');
    }
    const byKey = new Map(own.map((row) => [this.owner.keyOf(row), row]));
    return [...byKey].filter(([key]) => !this.isIn(parent, key)).map(([, row]) => row);
  }

  /** Puts rows under a parent, out of where they were. */
  private place(rows: readonly T[], parent: unknown): LeftRows {
    const leaving = new Map<unknown, Set<unknown>>();
    for (const row of rows) {
      const key = this.owner.keyOf(row);
      const old = this.rows.get(key);
      if (old && old.parent !== parent) {
        leaving.set(old.parent, (leaving.get(old.parent) ?? new Set()).add(key));
      }
      this.put(key, { row, parent });
    }
    leaving.forEach((keys, from) => this.takeOut(keys, from));
    return leaving;
  }

  private put(key: unknown, placed: PlacedRow<T>): void {
    const old = this.rows.get(key);
    if (old && old.row !== placed.row) {
      this.replaced.add(key);
    }
    if (old?.parent !== placed.parent) {
      this.news.add(key);
    }
    this.lastParents.set(key, placed.parent);
    this.rows.set(key, placed);
  }

  private takeOut(keys: ReadonlySet<unknown>, from: unknown): void {
    this.top = this.top.filter((key) => from !== null || !keys.has(key));
    this.elsewhere = this.elsewhere.filter((key) => from !== null || !keys.has(key));
    const content = this.contents.get(from);
    if (content) {
      const left = content.entries.filter((row) => !keys.has(this.owner.keyOf(row as T)));
      content.list.change(content.entries, left);
      content.entries = left;
    }
  }

  /** Forgets rows, with all that is below them. */
  private drop(keys: readonly unknown[]): void {
    const gone = [...keys];
    while (gone.length > 0) {
      const key = gone.pop();
      this.keysOf(this.contents.get(key)?.entries ?? []).forEach((child) => gone.push(child));
      this.contents.delete(key);
      this.rows.delete(key);
    }
  }

  /** What was read under a row says nothing any more when its new object tells otherwise (D2, D6). */
  private renew(): void {
    for (const key of this.replaced) {
      const content = this.contents.get(key);
      const placed = this.rows.get(key);
      if (content && placed) {
        const isEmpty = content.entries.length === 0 && content.hasEnded;
        const isGone = content.isOld && !this.hasChildren(placed.row);
        if (isEmpty || isGone) {
          this.drop(this.keysOf(content.entries));
          this.contents.delete(key);
        }
      }
    }
    this.replaced = new Set();
  }

  /** Top rows may be a part of a larger tree, but a parent that is here has its own rows (D3). */
  private lookAtParents(topRows: readonly T[]): void {
    for (const row of topRows) {
      const parent = this.owner.parentOf(row);
      if (this.rows.has(parent)) {
        this.owner.warn('topRowHasParent');
      } else if (parent !== null) {
        this.topIds.add(parent);
      }
    }
  }

  private replaceRows(rows: ReadonlyMap<unknown, PlacedRow<T>>): void {
    rows.forEach((placed, key) => this.put(key, placed));
    for (const key of [...this.rows.keys()].filter((one) => !rows.has(one))) {
      this.rows.delete(key);
      this.contents.delete(key);
    }
  }

  /** Rows that went where nothing is read have a new parent too. */
  private noteParents(given: readonly T[]): void {
    for (const row of given) {
      const key = this.owner.keyOf(row);
      if (!this.rows.has(key)) {
        this.lastParents.set(key, this.owner.parentOf(row));
      }
    }
  }
}

/** The app gave a content other rows: its total follows. */
function changeEntries<T>(content: ReadContent<T>, entries: readonly T[]): void {
  content.list.change(content.entries, entries);
  if (content.total !== undefined) {
    content.total += entries.length - content.entries.length;
  }
  content.entries = entries;
}
