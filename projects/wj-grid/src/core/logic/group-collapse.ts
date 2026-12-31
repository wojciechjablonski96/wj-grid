/**
 * Groups of columns that open and close (#264, PR 2), one inside the other (#888, D8): which
 * groups can, and the columns that the state of the groups around them hides.
 */

import type { WjGridColumnBase, WjGridShowWhen } from '../model/wj-grid-column-base';
import { isHiddenByUser } from './shown-columns';

/** A declared group as collapse reads it. */
export interface NestedGroup {
  readonly parent?: string;
  /** When it is shown, by the state of its parent. */
  readonly showWhen?: WjGridShowWhen;
}

/** A column, or a group with the column in it, is shown in `groupId` in this state of it. */
export interface ShowCondition {
  readonly groupId: string;
  readonly showWhen: WjGridShowWhen;
}

/** The conditions of each column, by id: one for each group around it, from the innermost. */
export type ShowConditions = ReadonlyMap<string, readonly ShowCondition[]>;

/** A column as a group around it counts it. */
interface Member {
  readonly showWhen: WjGridShowWhen;
  /** It is in a child group, whose `showWhen` this is. */
  readonly isNested: boolean;
  readonly isAlwaysShown: boolean;
  readonly isHiddenByUser: boolean;
}

/** The declared groups by id; of repeated ids the first wins. */
export function firstById<Group extends { readonly id: string }>(
  groups: readonly Group[],
): ReadonlyMap<string, Group> {
  const byId = new Map<string, Group>();
  for (const group of groups) {
    if (!byId.has(group.id)) {
      byId.set(group.id, group);
    }
  }
  return byId;
}

/** A column or a group that is shown in one state only of the group it is in. */
export function closesWithGroup({ showWhen = 'always' }: Pick<NestedGroup, 'showWhen'>): boolean {
  return showWhen !== 'always';
}

/** The conditions of every declared column, by the declared groups. */
export function showConditions<T>(
  columns: readonly WjGridColumnBase<T>[],
  groups: ReadonlyMap<string, NestedGroup>,
): ShowConditions {
  return new Map(columns.map((column) => [column.id, conditionsOf(column, groups)]));
}

/** An unknown group ends the chain, and so does a circle of parents, before its second group. */
function conditionsOf<T>(
  column: WjGridColumnBase<T>,
  groups: ReadonlyMap<string, NestedGroup>,
): readonly ShowCondition[] {
  const conditions: ShowCondition[] = [];
  let groupId = column.columnGroup;
  let { showWhen } = column;
  while (groupId !== undefined && groups.has(groupId)) {
    conditions.push({ groupId, showWhen: showWhen ?? 'always' });
    const group: NestedGroup = groups.get(groupId)!;
    groupId = isInCircle(groupId, groups) ? undefined : group.parent;
    showWhen = group.showWhen;
  }
  return conditions;
}

/** The parents of the group lead back to it. */
function isInCircle(groupId: string, groups: ReadonlyMap<string, NestedGroup>): boolean {
  const seen = new Set<string>();
  let parent = groups.get(groupId)?.parent;
  while (parent !== undefined && parent !== groupId && !seen.has(parent)) {
    seen.add(parent);
    parent = groups.get(parent)?.parent;
  }
  return parent === groupId;
}

/**
 * The open state of each group that collapse applies to (#264, Terms): a group with a member
 * besides the always-shown column whose `showWhen` is not `'always'`, and in which both states
 * leave a member shown. A member counts unless the user hid it; `hideBelow` is left out, so the
 * grid's width never changes the result (D5). `isOpen` gives a group's state.
 */
export function collapseStates<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  visibility: Readonly<Record<string, boolean>>,
  conditions: ShowConditions,
  isOpen: (groupId: string) => boolean,
): ReadonlyMap<string, boolean> {
  const states = new Map<string, boolean>();
  const isHidden = (column: WjGridColumnBase<T>) => isHiddenByUser(column, visibility);
  for (const [groupId, members] of membersByGroup(columns, alwaysShown, conditions, isHidden)) {
    if (canClose(members) && emptyState(members) === null) {
      states.set(groupId, isOpen(groupId));
    }
  }
  return states;
}

/** The groups declared to close whose columns are all hidden in one state, with that state. */
export function emptyStates<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  conditions: ShowConditions,
): ReadonlyMap<string, 'open' | 'closed'> {
  const states = new Map<string, 'open' | 'closed'>();
  for (const [groupId, members] of membersByGroup(columns, alwaysShown, conditions, () => false)) {
    const state = canClose(members) ? emptyState(members) : null;
    if (state !== null) {
      states.set(groupId, state);
    }
  }
  return states;
}

/**
 * The columns that the state of the groups hides, each with the conditions that are not met, from
 * the innermost group. `states` holds only the groups that collapse applies to.
 */
export function hidingGroups(
  conditions: ShowConditions,
  alwaysShown: string | undefined,
  states: ReadonlyMap<string, boolean>,
): ShowConditions {
  const hiding = new Map<string, readonly ShowCondition[]>();
  for (const [id, around] of conditions) {
    const unmet = around.filter(({ groupId, showWhen }) => {
      const isOpen = states.get(groupId);
      return isOpen !== undefined && !isShownIn(showWhen, isOpen);
    });
    if (unmet.length > 0 && id !== alwaysShown) {
      hiding.set(id, unmet);
    }
  }
  return hiding;
}

/** Two sets of open states by value, so a toggle that changes nothing stops there. */
export function sameStates(
  a: ReadonlyMap<string, boolean>,
  b: ReadonlyMap<string, boolean>,
): boolean {
  return a.size === b.size && [...a].every(([id, isOpen]) => b.get(id) === isOpen);
}

/**
 * The columns each group counts: its own, and those of its child groups when one of these closes
 * with it. Without such a child group they are left out, so an app that gives no group a
 * `showWhen` gets what it got before (#888, D8).
 */
function membersByGroup<T>(
  columns: readonly WjGridColumnBase<T>[],
  alwaysShown: string | undefined,
  conditions: ShowConditions,
  isHidden: (column: WjGridColumnBase<T>) => boolean,
): ReadonlyMap<string, readonly Member[]> {
  const byGroup = new Map<string, Member[]>();
  for (const column of columns) {
    const isAlwaysShown = column.id === alwaysShown;
    const hidden = isHidden(column);
    (conditions.get(column.id) ?? []).forEach(({ groupId, showWhen }, depth) => {
      const members = byGroup.get(groupId) ?? [];
      members.push({ showWhen, isNested: depth > 0, isAlwaysShown, isHiddenByUser: hidden });
      byGroup.set(groupId, members);
    });
  }
  return new Map([...byGroup].map(([groupId, members]) => [groupId, countedMembers(members)]));
}

function countedMembers(members: readonly Member[]): readonly Member[] {
  const own = members.filter((member) => !member.isNested);
  const nested = members.filter((member) => member.isNested);
  return canClose(nested) ? members : own;
}

/** One of the members shows only in one state; the always-shown column never does. */
function canClose(members: readonly Member[]): boolean {
  return members.some((member) => !member.isAlwaysShown && closesWithGroup(member));
}

/** The state that would show none of the members, or null. */
function emptyState(members: readonly Member[]): 'open' | 'closed' | null {
  const keepsOne = (isOpen: boolean) =>
    members.some(
      (member) =>
        member.isAlwaysShown || (!member.isHiddenByUser && isShownIn(member.showWhen, isOpen)),
    );
  if (!keepsOne(true)) {
    return 'open';
  }
  return keepsOne(false) ? null : 'closed';
}

function isShownIn(showWhen: WjGridShowWhen, isOpen: boolean): boolean {
  return showWhen === 'always' || (showWhen === 'open') === isOpen;
}
