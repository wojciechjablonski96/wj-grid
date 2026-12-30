/**
 * Where a dragged unit would start in each of its places, and the one nearest to where it is held
 * (#858, D3): pure functions over trees and the heights of the rows.
 */

import type { ChooserNode } from '../logic/chooser-tree';
import type { MoveUnit } from '../logic/column-moves';
import type { ListPlace } from './column-list-drag';

/** The heights of the rows, in px. */
export interface RowHeights {
  /** By column id. */
  readonly columns: ReadonlyMap<string, number>;
  /** Those of the headings, by group id. */
  readonly groups: ReadonlyMap<string, number>;
}

/**
 * A place, with where the unit starts and ends in it and how tall its list is, in px from the top
 * of the list.
 */
export interface MeasuredPlace extends ListPlace {
  readonly start: number;
  readonly end: number;
  readonly listHeight: number;
}

/** The ids of the unit's columns, in list order, in the tree of its own place. */
export function columnsOf(unit: MoveUnit, tree: readonly ChooserNode[]): ReadonlySet<string> {
  if (unit.kind === 'column') {
    return new Set([unit.id]);
  }
  const run = runsIn(tree).find(
    ({ groupId, children }) =>
      groupId === unit.groupId && children.some((child) => holds(child, unit.originId)),
  );
  return new Set(run && idsIn(run.children));
}

/** Whether `node` holds only columns of the unit. */
export function isOfUnit(node: ChooserNode, unitIds: ReadonlySet<string>): boolean {
  return node.kind === 'column'
    ? unitIds.has(node.id)
    : node.children.every((child) => isOfUnit(child, unitIds));
}

/**
 * The heights of the unit's own headings above the pressed row (D3); 0 for a group held by its
 * outermost heading.
 */
export function leadOf(
  own: ListPlace,
  unitIds: ReadonlySet<string>,
  unit: MoveUnit,
  heights: RowHeights,
): number {
  const first = firstOfUnit(own.tree, unitIds);
  let lead = 0;
  for (let node = first; node?.kind === 'group'; node = node.children[0]) {
    if (unit.kind === 'group' && node.groupId === unit.groupId) {
      break;
    }
    lead += heights.groups.get(node.groupId) ?? 0;
  }
  return lead;
}

/** Each place with its measures; `null` when a height is missing. */
export function measurePlaces(
  places: readonly ListPlace[],
  unitIds: ReadonlySet<string>,
  heights: RowHeights,
): readonly MeasuredPlace[] | null {
  const measured: MeasuredPlace[] = [];
  for (const place of places) {
    const measures = measure(place.tree, unitIds, heights);
    if (!measures) {
      return null;
    }
    measured.push({ ...place, ...measures });
  }
  return measured;
}

/** The place whose start is nearest to `held`; on a tie the own one, then the first. */
export function nearestPlace(places: readonly MeasuredPlace[], held: number): MeasuredPlace {
  const distanceOf = ({ start }: MeasuredPlace): number => Math.abs(start - held);
  return places.reduce((best, place) => {
    const difference = distanceOf(place) - distanceOf(best);
    return difference < 0 || (difference === 0 && place.target === null) ? place : best;
  });
}

/** The unit's start and end in `tree`, and the height of the whole; `null` without a height. */
function measure(
  tree: readonly ChooserNode[],
  unitIds: ReadonlySet<string>,
  heights: RowHeights,
): Pick<MeasuredPlace, 'start' | 'end' | 'listHeight'> | null {
  let start = 0;
  let end: number | null = null;
  let top = 0;
  const addUp = (nodes: readonly ChooserNode[]): boolean =>
    nodes.every((node) => {
      const isOurs = isOfUnit(node, unitIds);
      if (isOurs && end === null) {
        start = top;
      }
      const height =
        node.kind === 'column' ? heights.columns.get(node.id) : heights.groups.get(node.groupId);
      if (height === undefined) {
        return false;
      }
      top += height;
      if (isOurs) {
        end = top;
      }
      return node.kind === 'column' || addUp(node.children);
    });
  return addUp(tree) ? { start, end: end ?? 0, listHeight: top } : null;
}

/** The first of the unit's outermost items, in list order. */
function firstOfUnit(
  nodes: readonly ChooserNode[],
  unitIds: ReadonlySet<string>,
): ChooserNode | undefined {
  for (const node of nodes) {
    if (isOfUnit(node, unitIds)) {
      return node;
    }
    const nested = node.kind === 'group' ? firstOfUnit(node.children, unitIds) : undefined;
    if (nested) {
      return nested;
    }
  }
  return undefined;
}

type Run = Extract<ChooserNode, { kind: 'group' }>;

function runsIn(nodes: readonly ChooserNode[]): Run[] {
  return nodes.flatMap((node) => (node.kind === 'group' ? [node, ...runsIn(node.children)] : []));
}

function idsIn(nodes: readonly ChooserNode[]): string[] {
  return nodes.flatMap((node) => (node.kind === 'column' ? [node.id] : idsIn(node.children)));
}

function holds(node: ChooserNode, id: string): boolean {
  return node.kind === 'column' ? node.id === id : node.children.some((child) => holds(child, id));
}
