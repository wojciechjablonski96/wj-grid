import { computed } from '@angular/core';
import type { MovableTreePort } from '../../core/contracts/movable-tree-port';
import { type RowPlace, type RowPlaces, areBeside } from '../../core/logic/row-places';
import type { TreeRow } from '../../core/logic/row-tree';
import { type TreePageRow, treePlaces } from '../../core/logic/tree-places';
import { withDescendants } from '../../core/logic/tree-selection';
import type { WjGridRowsMove } from '../../core/model/wj-grid-rows-move';
import type { HeldRows, MoveScope, PositionWithin } from './move-scope';

/** The rows of a page of a tree as a move sees them (#289, D10): they go with all under them. */
export class MovableTree<T> implements MoveScope<T> {
  readonly byKey = computed<ReadonlyMap<unknown, T>>(
    () =>
      new Map(
        this.rowsOfPage()
          .flatMap(({ node }) => [node, ...this.hiddenUnder(node)])
          .map(({ key, row }) => [key, row]),
      ),
  );

  /** The displayed rows; `null` for one that stands for rows of a server not here yet (#885). */
  private readonly page = computed<readonly (TreePageRow<T> | null)[]>(() => {
    const before = this.port.rowsBefore();
    return this.port.keys().map((_, index) => this.port.tree.shownAt(before + index));
  });

  private readonly rowsOfPage = computed(() => this.page().filter((row) => row !== null));

  constructor(private readonly port: MovableTreePort<T>) {}

  movedOf(keys: readonly unknown[]): ReadonlySet<unknown> {
    const goes = this.whichGo(new Set(keys));
    return new Set(keys.filter((key) => !goes(this.port.tree.nodeWith(key)?.parent?.key ?? null)));
  }

  /** Each row is looked at once, however deep it is. */
  whichGo(moved: ReadonlySet<unknown>): (key: unknown) => boolean {
    const known = new Map<unknown, boolean>();
    return (key) => {
      const passed: unknown[] = [];
      const { tree } = this.port;
      let node = tree.nodeWith(key) ?? tree.rowOfGap(key);
      while (node !== null && !moved.has(node.key) && !known.has(node.key)) {
        passed.push(node.key);
        node = node.parent;
      }
      const goes = node !== null && (known.get(node.key) ?? true);
      passed.forEach((one) => known.set(one, goes));
      return goes;
    };
  }

  placesFor({ held, moved }: HeldRows): RowPlaces | null {
    const { tree } = this.port;
    let node = tree.nodeWith(held);
    while (node !== null && !moved.has(node.key)) {
      node = node.parent;
    }
    const isOnPage = node !== null && this.rowsOfPage().some((row) => row.node === node);
    if (node === null || !isOnPage) {
      return null;
    }
    const places = treePlaces({
      rows: this.rowsOfPage(),
      moved,
      held: node,
      siblings: tree.siblingsUnder(node.parent),
      next: this.nextAfterPage(moved),
    });
    return places && placesOnPage(places, this.page());
  }

  /** Also what a filter hides or another page has: else they would be left without a parent. */
  leaving(moved: ReadonlySet<unknown>): readonly T[] {
    const nodes = [...this.byKey().keys()]
      .filter((key) => moved.has(key))
      .map((key) => this.port.tree.nodeWith(key)!);
    return withDescendants(nodes).map(({ row }) => row);
  }

  requestFor(place: RowPlace): Omit<WjGridRowsMove<T>, 'rows'> {
    const anchor = this.port.tree.nodeWith(place.anchorKey)?.row ?? null;
    return { anchor, side: place.side, changes: [], parent: this.parentOf(place)?.row ?? null };
  }

  positionOf(place: RowPlace, { held, moved }: HeldRows): PositionWithin {
    const { tree } = this.port;
    const parent = this.parentOf(place);
    const keys = tree.siblingsUnder(parent).map(({ key }) => key);
    const staying = keys.filter((key) => !moved.has(key));
    const next = keys.indexOf(place.anchorKey ?? held) + (place.side === 'after' ? 1 : 0);
    const before = keys.slice(0, next).filter((key) => !moved.has(key)).length;
    return {
      position: (place.kind === 'inside' ? staying.length : before) + 1,
      total: tree.isPartial(parent) ? null : staying.length + 1,
      label: parent && this.port.nameOf(parent.row),
    };
  }

  areAt(place: RowPlace, moved: ReadonlySet<unknown>): boolean {
    const { tree } = this.port;
    const into = this.parentOf(place);
    const parent = into && tree.nodeWith(into.key);
    if (into !== null && parent === null) {
      return false;
    }
    const keys = tree.siblingsUnder(parent).map(({ key }) => key);
    // Inside, the row they go after may be one that a filter hides.
    return place.kind === 'inside'
      ? [...moved].every((key) => keys.includes(key))
      : areBeside(keys, place, moved);
  }

  private parentOf(place: RowPlace): TreeRow<T> | null {
    return place.into as TreeRow<T> | null;
  }

  private hiddenUnder(node: TreeRow<T>): readonly TreeRow<T>[] {
    const { tree } = this.port;
    return node.children.length > 0 && !tree.isOpen(node.key) ? tree.allUnder(node) : [];
  }

  /** The first row after the page that stays; `null` when there is none. */
  private nextAfterPage(moved: ReadonlySet<unknown>): TreePageRow<T> | null {
    const goes = this.whichGo(moved);
    let index = this.port.rowsBefore() + this.page().length;
    let next = this.port.tree.shownAt(index);
    while (next !== null && goes(next.node.key)) {
      next = this.port.tree.shownAt(++index);
    }
    return next;
  }
}

/**
 * The places by displayed row, given by row of the app. What is dropped on a row for missing ones goes
 * where it would under the row above it.
 */
function placesOnPage(places: RowPlaces, page: readonly unknown[]): RowPlaces {
  const upper: number[] = [];
  const inside: number[] = [];
  const lower: number[] = [];
  let next = 0;
  for (const row of page) {
    const isGap = row === null;
    const at = isGap ? next - 1 : next++;
    upper.push(isGap ? places.lower[at] : places.upper[at]);
    inside.push(isGap ? -1 : places.inside[at]);
    lower.push(places.lower[at]);
  }
  return { places: places.places, start: places.start, home: places.home, upper, inside, lower };
}
