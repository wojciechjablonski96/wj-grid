import { type Signal, computed } from '@angular/core';
import type { RemotePort, RemoteTree, TreeContent } from '../core/contracts/remote-port';
import type { GroupKey } from '../core/logic/group-rows';
import type { TreeRest, TreeRow } from '../core/logic/row-tree';
import { TreeGap } from '../core/logic/tree-gap';

/** What {@link ServerTree} reads. */
export interface ServerTreeInputs {
  readonly remote: Signal<Pick<RemotePort, 'count' | 'hasMore' | 'tree'> | null>;
  /** The rows at the top that are here. */
  readonly topRows: () => readonly unknown[];
  /** How many rows are at the top, when so many of them are here. */
  readonly topCountOf: (loaded: number) => number;
}

/** What a server says of the rows under the others, and what is not here of them (#885). */
export class ServerTree<T> implements TreeRest<T, TreeGap<T>> {
  /** As it was sent; `null` while no server gives the rows shown as a tree. */
  readonly sent = computed<RemoteTree | null>(() => this.inputs.remote()?.tree() ?? null);

  /** One object for each row that ever stood for missing ones, by parent and blocks. */
  private readonly gapKeys = new Map<string, GroupKey>();
  /** The row that each of them was under. */
  private readonly gapParents = new Map<unknown, unknown>();

  constructor(private readonly inputs: ServerTreeInputs) {}

  /** The row for what is not here under a row; `null` when nothing is missing. */
  gapOf(node: TreeRow<T>): TreeGap<T> | null {
    const content = this.contentOf(node);
    if (content === null || (content.hasEnded && !this.isBlank(node, content))) {
      return null;
    }
    // Another block, another row: focus goes to the first row that came.
    return new TreeGap(this.gapKeyFor(node, content), node);
  }

  /** The key of the row that a gap row is or was under; `undefined` for another key. */
  parentOfGap(key: unknown): unknown {
    return this.gapParents.get(key);
  }

  /** Whether nothing more has to come under a row before it is simply open. */
  isRead(node: TreeRow<T>): boolean {
    const content = this.contentOf(node);
    return content !== null && !content.isOld && (content.blocks > 0 || content.hasEnded);
  }

  /** Whether what is here under a row is from before a reload. */
  isOld(node: TreeRow<T>): boolean {
    return this.contentOf(node)?.isOld ?? false;
  }

  /**
   * How many rows are directly under one, or at the top for `null`: those here when all are, else
   * what the server says; `null` when that cannot be (D12).
   */
  sizeOf(parent: TreeRow<T> | null): number | null {
    return parent === null ? this.topSize() : this.sizeUnder(parent);
  }

  private topSize(): number | null {
    const remote = this.inputs.remote();
    const isUnknown = !!remote?.hasMore() && remote.count()?.total === undefined;
    return isUnknown ? null : this.inputs.topCountOf(this.inputs.topRows().length);
  }

  private sizeUnder(node: TreeRow<T>): number | null {
    const content = this.contentOf(node);
    const here = node.children.length;
    const said = content?.total ?? this.countSaidOf(node);
    if (content?.hasEnded && !this.isBlank(node, content)) {
      return content.isOld ? Math.max(said ?? 0, here) : here;
    }
    // More is to come, so a number that is reached is wrong.
    return said !== null && said > here ? said : null;
  }

  /** The number that the app gives for the rows under one; `null` when it only says "some". */
  private countSaidOf({ row }: TreeRow<T>): number | null {
    const count = this.sent()?.childCount(row);
    return typeof count === 'number' ? count : null;
  }

  /** Whether the app took all the old rows under one: without a gap nothing would read it. */
  private isBlank({ row, children }: TreeRow<T>, { isOld }: TreeContent): boolean {
    return isOld && children.length === 0 && Number(this.sent()?.childCount(row)) > 0;
  }

  private contentOf({ key }: TreeRow<T>): TreeContent | null {
    return this.sent()?.contentOf(key) ?? null;
  }

  private gapKeyFor(parent: TreeRow<T>, { blocks }: TreeContent): GroupKey {
    const path = JSON.stringify([parent.key, blocks]);
    const key = this.gapKeys.get(path) ?? { path };
    this.gapKeys.set(path, key);
    this.gapParents.set(key, parent.key);
    return key;
  }
}
