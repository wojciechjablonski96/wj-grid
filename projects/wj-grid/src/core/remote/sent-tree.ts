import type { RemoteTree, TreeContent } from '../contracts/remote-port';
import type { TreeLinks } from '../logic/row-tree';
import type { PlacedRow } from './tree-change';

/** What the app says of a row. */
export interface TreeRowFacts<T> {
  childCount(row: T): number | boolean;
  matches(row: T): boolean;
}

/** The rows of a tree that are shown, as they are after one change. */
export class SentTree<T> implements RemoteTree {
  /** Each before those below it. */
  readonly rows: readonly T[];
  readonly links: TreeLinks;

  constructor(
    placed: ReadonlyMap<unknown, PlacedRow<T>>,
    private readonly contents: ReadonlyMap<unknown, TreeContent>,
    private readonly lastParents: ReadonlyMap<unknown, unknown>,
    private readonly facts: TreeRowFacts<T>,
  ) {
    this.rows = [...placed.values()].map(({ row }) => row);
    const parents = new Map([...placed].map(([key, { parent }]) => [key, parent]));
    this.links = { parents, circular: [] };
  }

  childCount(row: unknown): number | boolean {
    return this.facts.childCount(row as T);
  }

  matches(row: unknown): boolean {
    return this.facts.matches(row as T);
  }

  contentOf(key: unknown): TreeContent | null {
    return this.contents.get(key) ?? null;
  }

  parentOf(key: unknown): unknown {
    return this.lastParents.get(key);
  }
}
