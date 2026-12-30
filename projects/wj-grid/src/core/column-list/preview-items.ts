/** The list of the columns with a unit in another place (#858, D2): pure functions over its items. */

import type { ChooserNode } from '../logic/chooser-tree';
import type { ChooserGroupItem, ChooserItem } from './chooser-item';
import { isOfUnit } from './list-places';

/**
 * `items` as `tree` nests them, for a tree of the same columns. Each row keeps what its box and its
 * buttons say: a heading takes that of the run that holds its first column now.
 */
export function previewItems(
  items: readonly ChooserItem[],
  tree: readonly ChooserNode[],
): readonly ChooserItem[] {
  const columns = new Map<string, ChooserItem>();
  const runs = new Map<string, ChooserGroupItem>();
  const collect = (list: readonly ChooserItem[], around: readonly ChooserGroupItem[]): void => {
    for (const item of list) {
      if (item.kind === 'group') {
        collect(item.children, [...around, item]);
        continue;
      }
      columns.set(item.row.id, item);
      around.forEach((run) => runs.set(runKey(run.row.groupId, item.row.id), run));
    }
  };
  collect(items, []);
  const itemOf = (node: ChooserNode): ChooserItem => {
    if (node.kind === 'column') {
      return columns.get(node.id)!;
    }
    const { groupId, originId, depth } = node;
    const { row } = runs.get(runKey(groupId, originId))!;
    return {
      kind: 'group',
      row: { ...row, key: `${groupId}:${originId}`, originId, depth },
      children: node.children.map(itemOf),
    };
  };
  return tree.map(itemOf);
}

/** What tells an item from the others of its list. */
export function itemKey(item: ChooserItem): string {
  return item.kind === 'column' ? `column:${item.row.id}` : `group:${item.row.key}`;
}

/** The keys of the outermost items that hold only columns of the unit (D4). */
export function unitItemKeys(
  tree: readonly ChooserNode[],
  unitIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const keysIn = (nodes: readonly ChooserNode[]): string[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'column') {
        return unitIds.has(node.id) ? [`column:${node.id}`] : [];
      }
      return isOfUnit(node, unitIds)
        ? [`group:${node.groupId}:${node.originId}`]
        : keysIn(node.children);
    });
  return new Set(keysIn(tree));
}

/** A group and a column under it: together they name one run. */
function runKey(groupId: string, columnId: string): string {
  return JSON.stringify([groupId, columnId]);
}
