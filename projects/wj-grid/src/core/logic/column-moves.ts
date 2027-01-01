/**
 * Moves that keep column groups together (#447): the arranged order, the units a move carries,
 * and the legal places a unit can go. Pure functions over column ids, shared by every move path.
 */

import type { WjGridPin } from '../model/wj-grid-column-base';
import type { HeaderBounds, MoveDirection, MoveTarget } from './column-order';

/** What a move carries: one column, or the fragment of a group over its origin column. */
export type MoveUnit =
  | { readonly kind: 'column'; readonly id: string }
  | { readonly kind: 'group'; readonly groupId: string; readonly originId: string };

/** The column a unit is moved from: the column itself, or the group fragment's origin. */
export function originOf(unit: MoveUnit): string {
  return unit.kind === 'column' ? unit.id : unit.originId;
}

/** The groups as moves see them, built once per change of the columns or the groups. */
export interface MoveGroups {
  /** Each declared column's group chain, outermost first; empty for a column in no group. */
  readonly chains: ReadonlyMap<string, readonly string[]>;
  /** The groups kept together, in declaration order. */
  readonly kept: ReadonlySet<string>;
}

/** A place a unit can go, between two shown columns of its side or at one end. */
export interface Placement {
  /** Where the unit goes; `null` for the place it already has. */
  readonly target: MoveTarget | null;
  /** The shown column just before the unit once it is there, or `null` at the start. */
  readonly previous: string | null;
  /** The shown column just after the unit once it is there, or `null` at the end. */
  readonly next: string | null;
}

/** The ids of the sides, in the order they are shown. */
const SIDES = ['start', 'none', 'end'] as const;

type SideKey = (typeof SIDES)[number];

/**
 * `order` with `ids` taken out and put back, in their order in `order`, before or after
 * `target.anchorId`. Returns `order` itself when nothing changes, when no id is in it, when the
 * anchor is not in it, or when the anchor is one of the ids.
 */
export function moveBlock(
  order: readonly string[],
  ids: readonly string[],
  target: MoveTarget,
): readonly string[] {
  const moving = new Set(ids);
  if (moving.has(target.anchorId) || !order.includes(target.anchorId)) {
    return order;
  }
  const block = order.filter((id) => moving.has(id));
  if (block.length === 0) {
    return order;
  }
  const result = order.filter((id) => !moving.has(id));
  const anchor = result.indexOf(target.anchorId);
  result.splice(target.side === 'before' ? anchor : anchor + 1, 0, ...block);
  return sameIds(result, order) ? order : result;
}

/**
 * Whether every kept group's columns form one run on each side. Unknown ids (not declared
 * columns) are ignored: they never split a run.
 */
export function isArranged(
  order: readonly string[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
): boolean {
  if (groups.kept.size === 0) {
    return true;
  }
  return SIDES.every((side) => {
    const sequence = sideSequence(order, groups, sides, side);
    return [...groups.kept].every((groupId) => runsOf(sequence, memberOf(groups, groupId)) <= 1);
  });
}

/**
 * The arranged order (D3): on each side, each kept group that is split is gathered around its
 * longest run (the earliest on a tie), inner groups first. Its columns before that run move to
 * just before it, those after it to just after it, each keeping their order. Each side's rebuilt
 * sequence goes back into the places that side held, and unknown ids keep theirs. Returns
 * `order` itself when nothing is split.
 */
export function regather(
  order: readonly string[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
): readonly string[] {
  if (groups.kept.size === 0) {
    return order;
  }
  const kept = innermostFirst(groups);
  const result = [...order];
  for (const side of SIDES) {
    const slots = order.flatMap((id, index) =>
      groups.chains.has(id) && sideKey(sides, id) === side ? [index] : [],
    );
    let sequence: readonly string[] = slots.map((index) => order[index]);
    for (const groupId of kept) {
      sequence = gather(sequence, memberOf(groups, groupId));
    }
    slots.forEach((slot, index) => (result[slot] = sequence[index]));
  }
  return sameIds(result, order) ? order : result;
}

/**
 * The ids a unit moves, in order: `[id]` for a column. For a group, the run of its columns over
 * the origin column among the shown columns of its side, from the first to the last shown one,
 * widened over hidden columns of the group next to it (D6). Hidden columns of other groups inside
 * that span stay where they are. Empty when the origin column is not shown or not in the group.
 */
export function unitIds(
  unit: MoveUnit,
  order: readonly string[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
  shownIds: ReadonlySet<string>,
): readonly string[] {
  if (unit.kind === 'column') {
    return [unit.id];
  }
  const isMember = memberOf(groups, unit.groupId);
  if (!shownIds.has(unit.originId) || !isMember(unit.originId)) {
    return [];
  }
  const side = sideKey(sides, unit.originId);
  const sequence = sideSequence(order, groups, sides, side);
  const [first, last] = shownSpan(sequence, unit.originId, isMember, shownIds);
  const start = widen(sequence, first, -1, isMember, shownIds);
  const end = widen(sequence, last, 1, isMember, shownIds);
  return sequence.slice(start, end + 1).filter(isMember);
}

/**
 * The places a unit can go, in logical order, its own place included (D4, D5). Each gap between
 * two shown columns of the unit's side, outside the unit, and each end, is one placement. Towards
 * the end of the unit's own place a gap tries `after` its previous column first, towards the start
 * `before` its next one, and falls back to the other, then to the places among its hidden columns
 * (#987); a gap where none leaves the order arranged is left out. Empty when the unit's origin
 * column is not shown. `order` must be arranged.
 */
export function legalPlacements(
  order: readonly string[],
  unit: MoveUnit,
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
  shownIds: ReadonlySet<string>,
): readonly Placement[] {
  const ids = unitIds(unit, order, groups, sides, shownIds);
  if (ids.length === 0 || !shownIds.has(originOf(unit))) {
    return [];
  }
  const moving = new Set(ids);
  const side = sideKey(sides, ids[0]);
  const first = order.indexOf(ids[0]);
  const sequence = sideSequence(order, groups, sides, side).filter((id) => !moving.has(id));
  const outside = sequence.filter((id) => shownIds.has(id));
  const own = outside.filter((id) => order.indexOf(id) < first).length;
  const placements: Placement[] = [];
  for (let gap = 0; gap <= outside.length; gap++) {
    const previous = outside[gap - 1] ?? null;
    const next = outside[gap] ?? null;
    const targets = [
      ...candidates(previous, next, gap > own),
      ...hiddenCandidates(sequence, previous, next),
    ];
    const target = gap === own ? null : legalTarget(order, ids, targets, groups, sides);
    if (gap === own || target) {
      placements.push({ target, previous, next });
    }
  }
  return placements;
}

/**
 * The placement nearest the content x `x`: each covers the space between the edge of its
 * previous header and the edge of its next one in `bounds` (mirrored when `rtl`), open at the
 * ends. The unit's own place wins a tie, else the earliest. A placement whose neighbours are not
 * measured is never chosen. `null` when none is.
 */
export function nearestPlacement(
  placements: readonly Placement[],
  bounds: readonly HeaderBounds[],
  x: number,
  rtl: boolean,
): Placement | null {
  const byId = new Map(bounds.map((bound) => [bound.id, bound]));
  let best: Placement | null = null;
  let nearest = Infinity;
  for (const placement of placements) {
    const distance = distanceTo(placement, byId, x, rtl);
    const closer = distance < nearest || (distance === nearest && placement.target === null);
    if (Number.isFinite(distance) && closer) {
      best = placement;
      nearest = distance;
    }
  }
  return best;
}

/**
 * Where the unit `ids` is once it is at `placement`, from the `bounds` it was measured at (#857,
 * D4). Towards the end it finishes where the column before it ended; towards the start it begins
 * where the column after it began. `null` when the unit or that column is not measured.
 */
export function slotOf(
  placement: Placement,
  bounds: readonly HeaderBounds[],
  ids: ReadonlySet<string>,
  rtl: boolean,
): Pick<HeaderBounds, 'left' | 'right'> | null {
  const own = bounds.filter((bound) => ids.has(bound.id));
  if (own.length === 0) {
    return null;
  }
  const left = Math.min(...own.map((bound) => bound.left));
  const right = Math.max(...own.map((bound) => bound.right));
  if (placement.target === null) {
    return { left, right };
  }
  const first = bounds.indexOf(own[0]);
  const towardsEnd = bounds.findIndex((bound) => bound.id === placement.previous) > first;
  const neighbourId = towardsEnd ? placement.previous : placement.next;
  const neighbour = bounds.find((bound) => bound.id === neighbourId);
  if (!neighbour) {
    return null;
  }
  const width = right - left;
  return towardsEnd === rtl
    ? { left: neighbour.left, right: neighbour.left + width }
    : { left: neighbour.right - width, right: neighbour.right };
}

/**
 * The kept group that stops a unit at its edge towards `direction` (§ 7): the innermost kept group
 * of the unit's chain (above its own group for a group unit) whose run ends at the unit's edge,
 * when a shown column of the side lies beyond it. `null` when the side's edge stops it.
 */
export function limitGroup(
  unit: MoveUnit,
  direction: MoveDirection,
  order: readonly string[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
  shownIds: ReadonlySet<string>,
): string | null {
  const ids = unitIds(unit, order, groups, sides, shownIds);
  const edgeId = direction === 'end' ? ids.at(-1) : ids[0];
  if (edgeId === undefined) {
    return null;
  }
  const sequence = sideSequence(order, groups, sides, sideKey(sides, edgeId));
  const step = direction === 'end' ? 1 : -1;
  const beyond = (index: number): string[] =>
    step === 1 ? sequence.slice(index + 1) : sequence.slice(0, index);
  if (!beyond(sequence.indexOf(edgeId)).some((id) => shownIds.has(id))) {
    return null;
  }
  return (
    enclosingGroups(unit, groups)
      .filter((groupId) => groups.kept.has(groupId))
      .find((groupId) => runEndsAt(sequence, edgeId, step, memberOf(groups, groupId))) ?? null
  );
}

/** The groups a unit is inside, innermost first: for a group unit, those above its group. */
function enclosingGroups(unit: MoveUnit, groups: MoveGroups): readonly string[] {
  const chain = groups.chains.get(originOf(unit)) ?? [];
  const above = unit.kind === 'column' ? chain : chain.slice(0, chain.indexOf(unit.groupId));
  return [...above].reverse();
}

/** Whether the run of members over `id` ends at `id` going `step`. */
function runEndsAt(
  sequence: readonly string[],
  id: string,
  step: 1 | -1,
  isMember: (id: string) => boolean,
): boolean {
  const neighbour = sequence[sequence.indexOf(id) + step];
  return neighbour === undefined || !isMember(neighbour);
}

/** The two targets for a gap, in the order D5 tries them; a missing neighbour gives none. */
function candidates(
  previous: string | null,
  next: string | null,
  towardsEnd: boolean,
): MoveTarget[] {
  const after: MoveTarget[] = previous === null ? [] : [{ anchorId: previous, side: 'after' }];
  const before: MoveTarget[] = next === null ? [] : [{ anchorId: next, side: 'before' }];
  return towardsEnd ? [...after, ...before] : [...before, ...after];
}

/** The targets next to the hidden columns of a gap: a kept group can end at one of them. */
function hiddenCandidates(
  sequence: readonly string[],
  previous: string | null,
  next: string | null,
): MoveTarget[] {
  const start = previous === null ? 0 : sequence.indexOf(previous) + 1;
  const end = next === null ? sequence.length : sequence.indexOf(next);
  return sequence.slice(start, end).flatMap((anchorId): MoveTarget[] => [
    { anchorId, side: 'before' },
    { anchorId, side: 'after' },
  ]);
}

/** The first candidate whose move leaves the order arranged, or `null`. */
function legalTarget(
  order: readonly string[],
  ids: readonly string[],
  targets: readonly MoveTarget[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
): MoveTarget | null {
  return targets.find((target) => isArranged(moveBlock(order, ids, target), groups, sides)) ?? null;
}

/** How far x is from a placement's space, 0 inside it; `Infinity` when it is not measured. */
function distanceTo(
  placement: Placement,
  bounds: ReadonlyMap<string, HeaderBounds>,
  x: number,
  rtl: boolean,
): number {
  const previous = placement.previous === null ? null : bounds.get(placement.previous);
  const next = placement.next === null ? null : bounds.get(placement.next);
  if (previous === undefined || next === undefined) {
    return Infinity;
  }
  const [leftOf, rightOf] = rtl ? [next, previous] : [previous, next];
  const low = leftOf?.right ?? -Infinity;
  const high = rightOf?.left ?? Infinity;
  return Math.max(low - x, x - high, 0);
}

/**
 * `sequence` with the members gathered around their longest run (the earliest on a tie). Returns
 * `sequence` itself when the members already form one run.
 */
function gather(sequence: readonly string[], isMember: (id: string) => boolean): readonly string[] {
  const runs = memberRuns(sequence, isMember);
  if (runs.length <= 1) {
    return sequence;
  }
  const [start, end] = runs.reduce(
    (longest, run) => (run[1] - run[0] > longest[1] - longest[0] ? run : longest),
    runs[0],
  );
  const outside = (from: number, to: number): string[] =>
    sequence.slice(from, to).filter((id) => !isMember(id));
  return [...outside(0, start), ...sequence.filter(isMember), ...outside(end, sequence.length)];
}

/** The runs of members in `sequence`, as `[start, end)` index pairs, in order. */
function memberRuns(
  sequence: readonly string[],
  isMember: (id: string) => boolean,
): [number, number][] {
  const runs: [number, number][] = [];
  sequence.forEach((id, index) => {
    if (!isMember(id)) {
      return;
    }
    const last = runs.at(-1);
    if (last?.[1] === index) {
      last[1] = index + 1;
    } else {
      runs.push([index, index + 1]);
    }
  });
  return runs;
}

/** How many runs of members `sequence` has. */
function runsOf(sequence: readonly string[], isMember: (id: string) => boolean): number {
  return memberRuns(sequence, isMember).length;
}

/** The first and last index of the shown members' run over `originId`, in `sequence`. */
function shownSpan(
  sequence: readonly string[],
  originId: string,
  isMember: (id: string) => boolean,
  shownIds: ReadonlySet<string>,
): [number, number] {
  const origin = sequence.indexOf(originId);
  const isShown = (index: number): boolean => shownIds.has(sequence[index]);
  // A shown column outside the group ends the run; hidden ones do not.
  const inRun = (index: number): boolean => !isShown(index) || isMember(sequence[index]);
  const isShownMember = (index: number): boolean => isShown(index) && isMember(sequence[index]);
  let first = origin;
  let last = origin;
  for (let index = origin - 1; index >= 0 && inRun(index); index--) {
    first = isShownMember(index) ? index : first;
  }
  for (let index = origin + 1; index < sequence.length && inRun(index); index++) {
    last = isShownMember(index) ? index : last;
  }
  return [first, last];
}

/** `index` moved `step` by step over the hidden members next to it. */
function widen(
  sequence: readonly string[],
  index: number,
  step: 1 | -1,
  isMember: (id: string) => boolean,
  shownIds: ReadonlySet<string>,
): number {
  let edge = index;
  while (isMember(sequence[edge + step] ?? '') && !shownIds.has(sequence[edge + step])) {
    edge += step;
  }
  return edge;
}

/** The declared ids of one side, in order. */
function sideSequence(
  order: readonly string[],
  groups: MoveGroups,
  sides: ReadonlyMap<string, WjGridPin>,
  side: SideKey,
): readonly string[] {
  return order.filter((id) => groups.chains.has(id) && sideKey(sides, id) === side);
}

/** Whether a column is inside a group, at any depth. */
function memberOf(groups: MoveGroups, groupId: string): (id: string) => boolean {
  return (id) => groups.chains.get(id)?.includes(groupId) ?? false;
}

/** The kept groups, the deepest first, then in declaration order. */
function innermostFirst(groups: MoveGroups): readonly string[] {
  const depth = new Map<string, number>();
  for (const chain of groups.chains.values()) {
    chain.forEach((groupId, index) => depth.set(groupId, index));
  }
  return [...groups.kept]
    .filter((groupId) => depth.has(groupId))
    .sort((a, b) => depth.get(b)! - depth.get(a)!);
}

function sideKey(sides: ReadonlyMap<string, WjGridPin>, id: string): SideKey {
  const side = sides.get(id);
  return side === 'start' || side === 'end' ? side : 'none';
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
