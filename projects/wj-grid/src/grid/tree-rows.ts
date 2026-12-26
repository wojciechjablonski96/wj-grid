import { type Signal, computed, linkedSignal } from '@angular/core';
import {
  type RowTree,
  type TreePlace,
  type TreeRow,
  closedAround,
  matchesAndAbove,
  rowTree,
  shownTree,
  treeLinks,
} from '../core/logic/row-tree';
import { countsUnder, withDescendants } from '../core/logic/tree-selection';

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
  readonly rowsOpen: Signal<boolean>;
  /** The filters of the user, by value; `null` without any. The app's `rowFilter` is not one. */
  readonly userFilters: Signal<unknown>;
  /** A server gives the rows: it would have to make the tree. */
  readonly isRemote: Signal<boolean>;
}

const NO_KEYS: ReadonlySet<unknown> = new Set();
const NO_COUNTS: ReadonlyMap<unknown, number> = new Map();

/** The rows in a tree, and which of them are open (#286). */
export class TreeRows<T> {
  readonly isOn = computed(() => this.inputs.parentId() !== undefined && !this.inputs.isRemote());

  /** Who is under whom; a sort or a filter changes nothing here. */
  readonly links = computed(() =>
    treeLinks(this.inputs.source(), this.inputs.rowKey, this.inputs.parentId() ?? (() => null)),
  );

  readonly tree = computed<RowTree<T>>(() =>
    rowTree(this.inputs.sortedRows(), this.inputs.rowKey, this.links()),
  );

  /** The keys of the rows that match; `null` when no filter leaves a row out. */
  private readonly matching = computed<ReadonlySet<unknown> | null>(() => {
    const rows = this.inputs.viewRows();
    return rows.length === this.inputs.source().length
      ? null
      : new Set(rows.map(this.inputs.rowKey));
  });

  /** The matching rows and those above them; `null` when that is every row. */
  private readonly kept = computed(() => {
    const matching = this.matching();
    return matching === null ? null : matchesAndAbove(this.tree(), [...matching]);
  });

  /** What the user closed while a filter takes effect; a change of the filters forgets it (D3). */
  readonly closedInFilter = linkedSignal<unknown, ReadonlySet<unknown>>({
    source: () => this.inputs.userFilters(),
    computation: () => NO_KEYS,
  });

  /** While the user filters, every row is open until closed, so no match is hidden. */
  readonly isFiltering = computed(() => this.inputs.userFilters() !== null);

  private readonly shown = computed(() =>
    shownTree(
      this.keptOf(this.tree().roots),
      (node) => this.childrenOf(node),
      (node) => this.isOpen(node.key),
    ),
  );

  /** The rows shown, on every page. */
  readonly items = computed(() => this.shown().rows);

  /** Every row, a parent before those under it. */
  private readonly inOrder = computed(() => withDescendants(this.tree().roots));

  /** How many matching rows each row has under it, by its key (D9). */
  readonly countsUnder = computed(() => countsUnder(this.inOrder(), (key) => this.isMatch(key)));

  constructor(private readonly inputs: TreeRowsInputs<T>) {}

  /** The row with this key, whether shown or not. */
  nodeWith(key: unknown): TreeRow<T> | null {
    return this.tree().byKey.get(key) ?? null;
  }

  /** The rows directly under a row that the filters leave. */
  childrenOf(node: TreeRow<T>): readonly TreeRow<T>[] {
    return this.keptOf(node.children);
  }

  isOpen(key: unknown): boolean {
    if (this.isFiltering()) {
      return !this.closedInFilter().has(key);
    }
    const id = String(key);
    const open = this.inputs.openRows();
    return Object.hasOwn(open, id) ? open[id] : this.inputs.rowsOpen();
  }

  /** Whether a row is there only for those under it: the filters leave it out (D3). */
  isContext(key: unknown): boolean {
    if (!this.isOn() || this.matching()?.has(key) !== false) {
      return false;
    }
    const node = this.nodeWith(key);
    return node !== null && this.kept()!.has(node);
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

  /** The keys of some rows and of all those above them. */
  withAbove(keys: readonly unknown[]): ReadonlySet<unknown> {
    const nodes = matchesAndAbove(this.tree(), keys);
    return new Set([...nodes].map(({ key }) => key));
  }

  private isMatch(key: unknown): boolean {
    return this.matching()?.has(key) ?? true;
  }

  placeAt(index: number): TreePlace | null {
    return this.shown().places[index] ?? null;
  }

  /** The row that stands for one no longer shown: the outermost closed one around it. */
  heirOf(key: unknown): unknown {
    const node = this.nodeWith(key);
    return node && (closedAround(node, (above) => this.isOpen(above.key))?.key ?? null);
  }

  private keptOf(nodes: readonly TreeRow<T>[]): readonly TreeRow<T>[] {
    const kept = this.kept();
    return kept === null ? nodes : nodes.filter((node) => kept.has(node));
  }
}
