import { computed, signal } from '@angular/core';
import type { LoadedContent } from '../core/contracts/content-loads-port';
import type { ShownTree, TreeRow } from '../core/logic/row-tree';
import { TreeGap } from '../core/logic/tree-gap';
import type { ContentToRead, ServerContents } from './content-queue';
import type { ServerTree } from './server-tree';
import type { ContentKey } from '../core/logic/content-key';

/** What {@link TreeContents} reads of the tree. */
export interface TreeContentsInputs<T> {
  readonly shown: () => ShownTree<T, TreeGap<T>>;
  readonly server: Pick<ServerTree<T>, 'isOld' | 'isRead' | 'sizeOf'>;
  nodeWith(key: unknown): TreeRow<T> | null;
  isOpen(key: unknown): boolean;
  isContext(key: unknown): boolean;
}

/** Where some rows are among those shown: the first and the last. */
interface Span {
  readonly first: number;
  readonly last: number;
}

/** The rows under the others, as what a server gives block by block (#885, D7). */
export class TreeContents<T> implements ServerContents {
  /** The rows that the user opened, until they close them. */
  readonly openedByUser = signal<ReadonlySet<unknown>>(new Set());

  /** The open rows that the server has more under, or has newer, the topmost first. */
  readonly toRead = computed<readonly ContentToRead[]>(() => {
    const { isOpen, server, shown } = this.inputs;
    return shown().nodes.flatMap((node, index) => {
      if (node instanceof TreeGap) {
        // Old rows are read again as a whole, with what is missing of them.
        const isRest = !server.isOld(node.parent);
        return isRest ? [this.toReadAt(node.parent, { first: index, last: index })] : [];
      }
      const isOld = server.isOld(node) && isOpen(node.key);
      return isOld ? [this.toReadAt(node, this.spanUnder(index))] : [];
    });
  });

  constructor(private readonly inputs: TreeContentsInputs<T>) {}

  /** What is known of the rows under the one with this key; `null` when it is not here. */
  contentAt(key: ContentKey): LoadedContent | null {
    const node = this.inputs.nodeWith(key);
    const { server } = this.inputs;
    return (
      node && {
        hasGroups: false,
        isRead: server.isRead(node),
        isShownOpen: this.isShownOpen(node),
        loaded: node.children.length,
        size: server.sizeOf(node) ?? undefined,
      }
    );
  }

  /** Whether a row is open, and so is every row around it. */
  private isShownOpen(node: TreeRow<T>): boolean {
    for (let one: TreeRow<T> | null = node; one; one = one.parent) {
      if (!this.inputs.isOpen(one.key)) {
        return false;
      }
    }
    return true;
  }

  private toReadAt(node: TreeRow<T>, span: Span): ContentToRead {
    // The id of a row is a string or a number.
    return { key: node.key as ContentKey, ...span, waitsForButton: this.waitsForButton(node) };
  }

  /**
   * In a grid as tall as its rows every row is in view, so a tree that is all open would be read as
   * a whole: only what the user opened, or what may have a match below it, comes by itself.
   */
  private waitsForButton(node: TreeRow<T>): boolean {
    const { isContext, server } = this.inputs;
    const comesByItself = this.openedByUser().has(node.key) || isContext(node.key);
    return !server.isOld(node) && (server.isRead(node) || !comesByItself);
  }

  /** Where the rows under the one shown at `index` are. */
  private spanUnder(index: number): Span {
    const { places } = this.inputs.shown();
    let last = index;
    while (places[last + 1]?.level > places[index].level) {
      last++;
    }
    return { first: index + 1, last };
  }
}
