/**
 * The column chooser's list as nested runs (#450, D1, D2): pure functions over column ids, their
 * group chains and their pin sides.
 */

import type { WjGridPin } from '../model/wj-grid-column-base';

/** A column of the chooser's list, or a run of a group's adjacent columns. */
export type ChooserNode =
  | { readonly kind: 'column'; readonly id: string }
  | {
      readonly kind: 'group';
      readonly groupId: string;
      /** The run's first column. */
      readonly originId: string;
      /** 0 for a top-level group, 1 for a group inside it, and so on. */
      readonly depth: number;
      readonly children: readonly ChooserNode[];
    };

/** A run being built: its group, its first column and the nodes found so far. */
interface OpenRun {
  readonly groupId: string;
  readonly originId: string;
  readonly children: ChooserNode[];
}

/**
 * The ids, in list order, as nested runs: a run gathers the adjacent ids of one side whose
 * chains include its group. A change of side, or an id outside the group, ends the run, so a
 * group whose columns sit apart has one run for each place.
 *
 * @param ids the declared ids in the chooser's order, grouped by pin side.
 * @param chains each id's group chain, outermost first; an id without one is in no group.
 * @param sides each id's pin side; a missing one counts as unpinned.
 */
export function chooserTree(
  ids: readonly string[],
  chains: ReadonlyMap<string, readonly string[]>,
  sides: ReadonlyMap<string, WjGridPin>,
): readonly ChooserNode[] {
  const top: ChooserNode[] = [];
  const open: OpenRun[] = [];
  let side: WjGridPin | null = null;
  const close = (keep: number): void => {
    while (open.length > keep) {
      const run = open.pop()!;
      const node: ChooserNode = {
        kind: 'group',
        groupId: run.groupId,
        originId: run.originId,
        depth: open.length,
        children: run.children,
      };
      (open.at(-1)?.children ?? top).push(node);
    }
  };
  for (const id of ids) {
    const chain = chains.get(id) ?? [];
    const idSide = sideOf(sides, id);
    const kept = idSide === side ? commonDepth(open, chain) : 0;
    side = idSide;
    close(kept);
    for (const groupId of chain.slice(kept)) {
      open.push({ groupId, originId: id, children: [] });
    }
    (open.at(-1)?.children ?? top).push({ kind: 'column', id });
  }
  close(0);
  return top;
}

/** How many open runs, from the outermost, match the start of `chain`. */
function commonDepth(open: readonly OpenRun[], chain: readonly string[]): number {
  let depth = 0;
  while (depth < open.length && open[depth].groupId === chain[depth]) {
    depth++;
  }
  return depth;
}

function sideOf(sides: ReadonlyMap<string, WjGridPin>, id: string): WjGridPin {
  const side = sides.get(id);
  return side === 'start' || side === 'end' ? side : 'none';
}
