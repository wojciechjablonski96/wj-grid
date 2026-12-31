import { type Signal, computed, linkedSignal, signal } from '@angular/core';
import type { RemotePort } from '../core/contracts/remote-port';
import type { SelectableGroup } from '../core/contracts/row-selection-port';
import type { LoadPhase, RowLoad } from '../core/logic/row-load';
import type { WjGridLazyChildren } from '../core/model/wj-grid-lazy-children';
import {
  type RowTree,
  type ShownTree,
  type TreePlace,
  type TreeRow,
  closedAround,
  matchesAndAbove,
  rowTree,
  shownTree,
  treeLinks,
} from '../core/logic/row-tree';
import { TreeGap } from '../core/logic/tree-gap';
import type { TreePageRow } from '../core/logic/tree-places';
import { countsUnder, keysUnder, withDescendants } from '../core/logic/tree-selection';
import { ServerTree } from './server-tree';
import { TreeContents } from './tree-contents';

/** What {@link TreeRows} reads. */
export interface TreeRowsInputs<T> {
  /** Every row, as the app gives them. */
  readonly source: Signal<readonly T[]>;
  /** Every row, in the order of the sort. */
  readonly sortedRows: Signal<readonly T[]>;
  /** The rows that pass the filters. */
  readonly viewRows: Signal<readonly T[]>;
  readonly rowKey: (row: T) => unknown;
  /** `undefined` without a `rowId` too, which it needs. */
  readonly parentId: Signal<((row: T) => string | number | null | undefined) | undefined>;
  readonly openRows: Signal<Readonly<Record<string, boolean>>>;
  readonly rowsOpenByDefault: Signal<boolean>;
  /**
   * The filters of the user that the rows shown passed, by value; `null` without any. The app's
   * `rowFilter` is not one.
   */
  readonly userFilters: Signal<unknown>;
  readonly lazyChildren: Signal<WjGridLazyChildren<T> | undefined>;
  /** The server that gives the rows, which has to make the tree; `null` without one. */
  readonly remote: Signal<Pick<RemotePort, 'count' | 'hasMore' | 'isTree' | 'tree'> | null>;
  /** How many rows are at the top, when so many of them are here. */
  readonly topCountOf: (loaded: number) => number;
}

const NO_KEYS: ReadonlySet<unknown> = new Set();
const NO_COUNTS: ReadonlyMap<unknown, number> = new Map();

/** The rows in a tree, and which of them are open (#286). */
export class TreeRows<T> {
  readonly isOn = computed(
    () => this.inputs.parentId() !== undefined && (this.inputs.remote()?.isTree ?? true),
  );

  /** What a server says of the tree, when it gives one (#885). */
  readonly server: ServerTree<T>;

  /** The rows under the others as contents to read, with a server. */
  readonly contents: TreeContents<T>;

  /** Who is under whom; a sort or a filter changes nothing here. */
  readonly links = computed(
    () =>
      this.server.sent()?.links ??
      treeLinks(this.inputs.source(), this.inputs.rowKey, this.inputs.parentId() ?? (() => null)),
  );

  readonly tree = computed<RowTree<T>>(() =>
    rowTree(this.inputs.sortedRows(), this.inputs.rowKey, this.links()),
  );

  /** The keys of the rows that match; `null` when no filter leaves a row out. */
  private readonly matching = computed<ReadonlySet<unknown> | null>(() => {
    const sent = this.server.sent();
    const all = this.inputs.viewRows();
    const rows = sent === null ? all : all.filter((row) => sent.matches(row));
    return rows.length === this.inputs.source().length
      ? null
      : new Set(rows.map(this.inputs.rowKey));
  });

  /**
   * The matching rows and those above them; `null` when that is every row, as with a server: a
   * match may still be to come below a row that has none (#885, D8).
   */
  private readonly kept = computed(() => {
    const matching = this.matching();
    return matching === null || this.server.sent() !== null
      ? null
      : matchesAndAbove(this.tree(), [...matching]);
  });

  /** What the user closed while a filter takes effect; a change of the filters forgets it (D3). */
  readonly closedInFilter = linkedSignal<unknown, ReadonlySet<unknown>>({
    source: () => this.inputs.userFilters(),
    computation: () => NO_KEYS,
  });

  /** What came of the loads of the rows under some, by the key of the row they are under (D6). */
  readonly loads = signal<ReadonlyMap<unknown, RowLoad<T>>>(new Map());

  /** While the user filters, every row is open until closed, so no match is hidden. */
  readonly isFiltering = computed(() => this.inputs.userFilters() !== null);

  private readonly shown = computed(() => this.walkShown());

  /** The rows shown, on every page. */
  readonly items = computed(() => this.shown().rows);

  /**
   * The rows to look for something in (#882, D3): as if every row were open, but for those that
   * have still to load theirs, under which there may be only a part.
   */
  readonly rowsToFind = computed(
    () => this.walk((node) => !this.isUnread(node) || this.isOpen(node.key)).rows,
  );

  /** Whether some rows are not here yet: a load not asked for, going on or failed (#882, D3). */
  readonly hasRowsToLoad = computed(() => {
    if (!this.isOn()) {
      return false;
    }
    return this.server.sent() === null
      ? this.inOrder().some((node) => this.isToLoad(node) && this.loadOf(node) !== 'loaded')
      : this.inOrder().some((node) => this.server.gapOf(node) !== null);
  });

  /** Whether some rows under one, or at the top, are not here yet. */
  isPartial(parent: TreeRow<T> | null): boolean {
    if (this.server.sent() === null) {
      return parent !== null && this.isToLoad(parent);
    }
    return parent === null
      ? this.server.sizeOf(null) !== this.tree().roots.length
      : this.server.gapOf(parent) !== null;
  }

  /** Every row, a parent before those under it. */
  private readonly inOrder = computed(() => withDescendants(this.tree().roots));

  /** How many matching rows each row has under it, by its key (D9). */
  readonly countsUnder = computed(() => countsUnder(this.inOrder(), (key) => this.isMatch(key)));

  /** How many rows under each one miss some of theirs: once for all, as every row shown asks. */
  private readonly gapsUnder = computed(() =>
    countsUnder(this.inOrder(), (key) => this.isPartial(this.nodeWith(key))),
  );

  constructor(private readonly inputs: TreeRowsInputs<T>) {
    const { remote, topCountOf } = inputs;
    this.server = new ServerTree({ remote, topCountOf, topRows: () => this.tree().roots });
    this.contents = new TreeContents({
      server: this.server,
      shown: () => this.shown(),
      nodeWith: (key) => this.nodeWith(key),
      isOpen: (key) => this.isOpen(key),
      isContext: (key) => this.isContext(key),
    });
  }

  /** The row with this key, whether shown or not. */
  nodeWith(key: unknown): TreeRow<T> | null {
    return this.tree().byKey.get(key) ?? null;
  }

  /** The row that the row for missing ones is or was under; `null` for another key (#885). */
  rowOfGap(key: unknown): TreeRow<T> | null {
    return this.nodeWith(this.server.parentOfGap(key));
  }

  /** The rows directly under a row that the filters leave. */
  childrenOf(node: TreeRow<T>): readonly TreeRow<T>[] {
    return this.keptOf(node.children);
  }

  /** How many rows are directly under one, here or not; `null` when nobody knows (#885, D11). */
  sizeUnder(node: TreeRow<T>): number | null {
    return this.server.sent() === null ? this.childrenOf(node).length : this.server.sizeOf(node);
  }

  /** The rows under one, or those at the top, that the filters leave. */
  siblingsUnder(parent: TreeRow<T> | null): readonly TreeRow<T>[] {
    return parent === null ? this.keptOf(this.tree().roots) : this.childrenOf(parent);
  }

  /** All the rows under one that the filters leave, whether open or not, as displayed. */
  allUnder(node: TreeRow<T>): readonly TreeRow<T>[] {
    const all = shownTree(
      this.childrenOf(node),
      (under) => this.childrenOf(under),
      () => true,
    );
    return all.nodes;
  }

  /** All the rows here that the filters leave, as if every one were open. */
  allOpen(): ShownTree<T> {
    return this.walk(() => true);
  }

  private walk(isOpen: (node: TreeRow<T>) => boolean): ShownTree<T> {
    return shownTree(this.siblingsUnder(null), (node) => this.childrenOf(node), isOpen);
  }

  /** The rows of the open ones, with those that stand for what a server has still to send. */
  private walkShown(): ShownTree<T, TreeGap<T>> {
    return shownTree(
      this.siblingsUnder(null),
      (node) => this.childrenOf(node),
      (node) => this.isOpen(node.key),
      this.server.sent() === null ? undefined : this.server,
    );
  }

  /** A shown row, by its place on all pages; `null` after the last, and for missing rows. */
  shownAt(index: number): TreePageRow<T> | null {
    const { nodes, places } = this.shown();
    const node = nodes[index];
    return node === undefined || node instanceof TreeGap
      ? null
      : { node, level: places[index].level };
  }

  isOpen(key: unknown): boolean {
    const node = this.nodeWith(key);
    const isUnread = node !== null && this.isUnread(node);
    if (this.isFiltering()) {
      const hasMatches = !isUnread || this.childrenOf(node).length > 0;
      return hasMatches && !this.closedInFilter().has(key);
    }
    const id = String(key);
    const open = this.inputs.openRows();
    return !isUnread && (Object.hasOwn(open, id) ? open[id] : this.inputs.rowsOpenByDefault());
  }

  loadOf(node: TreeRow<T>): LoadPhase | null {
    const load = this.loads().get(node.key);
    if (load === undefined) {
      return null;
    }
    const isOutdated =
      (load.phase === 'failed' && !this.saysToLoad(node)) ||
      (load.phase === 'loaded' && this.isEmptyAgain(node, load.row)) ||
      (load.phase === 'empty' && (load.row !== node.row || node.children.length > 0));
    return isOutdated ? null : load.phase;
  }

  isToLoad(node: TreeRow<T>): boolean {
    return this.saysToLoad(node) && this.loadOf(node) !== 'empty';
  }

  needsLoad(node: TreeRow<T>): boolean {
    const isLoadedAndClosed = this.loadOf(node) === 'loaded' && !this.isOpen(node.key);
    return this.isToLoad(node) && (this.isUnread(node) || isLoadedAndClosed);
  }

  /** Whether a row has some to load that the user did not ask for yet: it is not simply open. */
  private isUnread(node: TreeRow<T>): boolean {
    const load = this.loadOf(node);
    return load !== 'loading' && load !== 'loaded' && this.isToLoad(node);
  }

  /** Whether the app took away what a row had loaded: a refresh, for one. */
  private isEmptyAgain(node: TreeRow<T>, loadedRow: T): boolean {
    return node.row !== loadedRow && node.children.length === 0 && this.saysToLoad(node);
  }

  /** A server tells what is under a row by itself (#885, D3). */
  private saysToLoad({ row }: TreeRow<T>): boolean {
    return this.server.sent() === null && this.inputs.lazyChildren()?.hasMore(row) === true;
  }

  /** Whether a row is there only for those under it: the filters leave it out (D3). */
  isContext(key: unknown): boolean {
    if (!this.isOn() || this.matching()?.has(key) !== false) {
      return false;
    }
    const node = this.nodeWith(key);
    return node !== null && (this.kept()?.has(node) ?? true);
  }

  /** The same of some rows only. */
  countsUnderOf(keys: ReadonlySet<unknown>): ReadonlyMap<unknown, number> {
    if (keys.size === 0) {
      return NO_COUNTS;
    }
    return countsUnder(this.inOrder(), (key) => keys.has(key) && this.isMatch(key));
  }

  /** The keys of the matching rows among `node` and all those under it, shown or not (D9). */
  matchesFrom(node: TreeRow<T>): readonly unknown[] {
    return withDescendants([node])
      .map(({ key }) => key)
      .filter((key) => this.isMatch(key));
  }

  /**
   * The keys of some rows and of all those above them; with a server also those of `selected` that
   * came under them, here or not (#885, D13).
   */
  goingWith(keys: readonly unknown[], selected: readonly unknown[]): ReadonlySet<unknown> {
    const sent = this.server.sent();
    const nodes = matchesAndAbove(this.tree(), keys);
    const under = sent && keysUnder(selected, new Set(keys), (key) => sent.parentOf(key));
    return new Set([...[...nodes].map(({ key }) => key), ...(under ?? [])]);
  }

  /**
   * Those of the rows that came, with all under them, which are under one of `selected`: the
   * nearest above that matches decides (#885, D13).
   */
  underSelected(came: readonly unknown[], selected: readonly unknown[]): readonly unknown[] {
    const news = new Set(came);
    const all = new Set(selected);
    const found = this.inOrder().filter(({ key, parent }) => {
      if (parent && news.has(parent.key)) {
        // A row that moved brought those under it, whose own parent is the same.
        news.add(key);
      }
      const isFound = news.has(key) && !this.isContext(key) && all.has(this.deciderFrom(parent));
      if (isFound) {
        all.add(key);
      }
      return isFound;
    });
    return found.map(({ key }) => key);
  }

  /** The key of the first row that matches, from one upwards. */
  private deciderFrom(node: TreeRow<T> | null): unknown {
    let above = node;
    while (above && this.isContext(above.key)) {
      above = above.parent;
    }
    return above?.key;
  }

  /**
   * What a row selects. With a server it stands for all that is in it, so no range takes it alone;
   * one that is there only for others cannot, and one selected before that is only unselected
   * (#885, D13).
   */
  selectableFrom(node: TreeRow<T>, isSelected: boolean): SelectableGroup {
    const isPlain = this.server.sent() === null;
    const isContext = this.isContext(node.key);
    return {
      keys: () => this.matchesFrom(node),
      isSpread: this.isOpen(node.key) && (isPlain || isContext),
      isInTree: true,
      isComplete: isPlain || !isContext || !(isSelected || this.hasGapFrom(node)),
    };
  }

  /** Whether some rows at any depth under one are not here. */
  private hasGapFrom(node: TreeRow<T>): boolean {
    return this.isPartial(node) || this.gapsUnder().has(node.key);
  }

  private isMatch(key: unknown): boolean {
    return this.matching()?.has(key) ?? true;
  }

  /** Which row at the top the row shown at `index` is, or is under; -1 without one. */
  outermostIndexAt(index: number): number {
    const shown = this.shown().nodes[index];
    let node = shown instanceof TreeGap ? shown.parent : shown;
    while (node?.parent) {
      node = node.parent;
    }
    return node === undefined ? -1 : this.siblingsUnder(null).indexOf(node);
  }

  placeAt(index: number): TreePlace | null {
    return this.shown().places[index] ?? null;
  }

  /** The row that stands for one no longer shown: the outermost closed one around it. */
  heirOf(key: unknown): unknown {
    const node = this.nodeWith(key);
    return node ? this.closedKeyAround(node) : this.heirOfGap(key);
  }

  /** The same for a row that stood for missing ones; `null` when others came in its place. */
  private heirOfGap(key: unknown): unknown {
    const parent = this.rowOfGap(key);
    if (parent === null) {
      return null;
    }
    const cameEmpty = parent.children.length === 0 && !this.isPartial(parent);
    const isClosed = cameEmpty || !this.isOpen(parent.key);
    return this.closedKeyAround(parent) ?? (isClosed ? parent.key : null);
  }

  private closedKeyAround(node: TreeRow<T>): unknown {
    return closedAround(node, (above) => this.isOpen(above.key))?.key ?? null;
  }

  private keptOf(nodes: readonly TreeRow<T>[]): readonly TreeRow<T>[] {
    const kept = this.kept();
    return kept === null ? nodes : nodes.filter((node) => kept.has(node));
  }
}
