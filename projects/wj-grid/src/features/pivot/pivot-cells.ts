import { type Signal, computed } from '@angular/core';
import { GroupRow } from '../../core/logic/group-rows';
import type { PivotPath } from './pivot-layout';

type Group = GroupRow<unknown>;

/**
 * The rows of each group by the path that they have (#888, D13). The rows of a group are put in
 * their paths once, the first time that a cell of it is asked for.
 */
export class PivotCells {
  /** The innermost path of each row. */
  private readonly pathOfRow = computed(() => {
    const paths = new Map<unknown, PivotPath>();
    const add = (path: PivotPath): void => {
      if (path.groups.length === 0) {
        path.rows.forEach((row) => paths.set(row, path));
      }
      path.groups.forEach(add);
    };
    this.roots().forEach(add);
    return paths;
  });

  /** Gone with their group, and all of them when the paths change. */
  private readonly cells = computed(() => {
    this.pathOfRow();
    return new WeakMap<Group, ReadonlyMap<PivotPath, Group>>();
  });

  constructor(private readonly roots: Signal<readonly PivotPath[]>) {}

  /** The rows of a group with a path, all of them for `null`; `null` when there are none. */
  groupAt(group: Group, path: PivotPath | null): Group | null {
    if (path === null) {
      return group;
    }
    const cells = this.cells();
    const known = cells.get(group) ?? this.split(group);
    cells.set(group, known);
    return known.get(path) ?? null;
  }

  private split({ key, columnId, valueKey, rows }: Group): ReadonlyMap<PivotPath, Group> {
    const rowsByPath = new Map<PivotPath, unknown[]>();
    for (const row of rows) {
      let path = this.pathOfRow().get(row) ?? null;
      while (path) {
        const same = rowsByPath.get(path) ?? [];
        same.push(row);
        rowsByPath.set(path, same);
        path = path.parent;
      }
    }
    return new Map(
      [...rowsByPath].map(([path, own]) => [
        path,
        new GroupRow(key, columnId, valueKey, null, own),
      ]),
    );
  }
}
