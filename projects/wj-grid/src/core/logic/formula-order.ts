import type { FormulaNode } from './formula-node';

/**
 * Gives nodes after those that they use, and finds the circles, in one pass and without recursion
 * (#887, D22): the algorithm of Tarjan for the strongly connected parts of a graph. A part is one
 * node, or all those of circles that share nodes, whichever of them is asked for first.
 */
export class FormulaOrder {
  private seen = 0;
  /** The way from the node that was asked for to the one that is followed now. */
  private readonly path: FormulaNode[] = [];
  /** The nodes whose part is not known to be complete. */
  private readonly open: FormulaNode[] = [];

  constructor(private readonly onPart: (part: readonly FormulaNode[], isCircle: boolean) => void) {}

  visit(asked: FormulaNode): void {
    if (asked.order > 0) {
      return;
    }
    this.enter(asked);
    while (this.path.length > 0) {
      const node = this.path.at(-1)!;
      if (node.next < node.useCount) {
        this.follow(node, node.useAt(node.next++));
      } else {
        this.leave(node);
      }
    }
  }

  private enter(node: FormulaNode): void {
    node.order = ++this.seen;
    node.low = node.order;
    node.isOpen = true;
    this.path.push(node);
    this.open.push(node);
  }

  private follow(node: FormulaNode, used: FormulaNode | null): void {
    if (!used) {
      return;
    }
    if (used.order === 0) {
      this.enter(used);
    } else if (used.isOpen) {
      node.low = Math.min(node.low, used.order);
      node.usesItself ||= used === node;
    }
  }

  private leave(node: FormulaNode): void {
    this.path.pop();
    const from = this.path.at(-1);
    if (from) {
      from.low = Math.min(from.low, node.low);
    }
    if (node.low === node.order) {
      const part = this.open.splice(this.open.lastIndexOf(node));
      part.forEach((member) => (member.isOpen = false));
      this.onPart(part, part.length > 1 || node.usesItself);
    }
  }
}
