/**
 * Column groups (#264): the header plan, a pure value that lists the group cells and spacers of
 * each group row, computed over the shown columns, never read from the DOM.
 */

import type { WjGridPin } from '../model/wj-grid-column-base';

/** A shown column as the header plan needs it: its innermost group and its chosen side. */
export interface PlannedColumn {
  readonly id: string;
  readonly columnGroup: string | undefined;
  readonly side: WjGridPin;
}

/** A declared group as the header plan needs it. */
export interface PlannedGroup {
  readonly header: string;
  readonly parent: string | undefined;
}

export interface HeaderPlanInput {
  /** The shown columns, in display order. */
  readonly columns: readonly PlannedColumn[];
  /** The declared groups, by id. */
  readonly groups: ReadonlyMap<string, PlannedGroup>;
  /** The open state of each group that collapse applies to (#264, PR 2); none by default. */
  readonly expanded?: ReadonlyMap<string, boolean>;
}

/** One header cell of a group: a fragment of it (D9). */
export interface GroupCell {
  readonly kind: 'group';
  readonly groupId: string;
  readonly header: string;
  /** The group id and the fragment's ordinal among the group's fragments: `contact#0`. */
  readonly key: string;
  /** The index of its first column among the shown columns. */
  readonly firstColumn: number;
  readonly span: number;
  /** The chosen side of the columns it spans (D7). */
  readonly side: WjGridPin;
  /** Whether the group is open; null when collapse does not apply to it (`aria-expanded`). */
  readonly expanded: boolean | null;
}

/** The empty area of a group row above columns whose chain is shorter than the row (D6). */
export interface Spacer {
  readonly kind: 'spacer';
  readonly firstColumn: number;
  readonly span: number;
  readonly side: WjGridPin;
}

export type GroupRowItem = GroupCell | Spacer;

export interface HeaderPlan {
  /** H: the group rows plus the leaf row. */
  readonly rowCount: number;
  /** Header rows 1 to H - 1, from the top; a group of depth d is in row d (D12). */
  readonly groupRows: readonly (readonly GroupRowItem[])[];
}

/** The plan of a grid without groups: the leaf row alone. */
export const NO_HEADER_PLAN: HeaderPlan = { rowCount: 1, groupRows: [] };

/**
 * The group rows over the shown columns. Each column's chain runs from its outermost group to
 * its innermost one; an unknown group or parent ends it, and a cycle is cut at the first
 * repeated id. H is the longest chain plus 1. In row d a cell ends where the group at depth d
 * changes, where the chosen side changes (D7), or where a column has no group at depth d; a run
 * of columns without one is a spacer, which also ends at a side.
 */
export function headerPlan(input: HeaderPlanInput): HeaderPlan {
  const chains = input.columns.map((column) => chainOf(column.columnGroup, input.groups));
  const depth = Math.max(0, ...chains.map((chain) => chain.length));
  if (depth === 0) {
    return NO_HEADER_PLAN;
  }
  const fragments = new Map<string, number>();
  const groupRows = Array.from({ length: depth }, (_, row) =>
    groupRow(input, chains, row, fragments),
  );
  return { rowCount: depth + 1, groupRows };
}

/** The ids of the chain of `groupId`, outermost first. */
export function chainOf(
  groupId: string | undefined,
  groups: ReadonlyMap<string, { readonly parent?: string | undefined }>,
): readonly string[] {
  const chain: string[] = [];
  let id = groupId;
  while (id !== undefined && groups.has(id) && !chain.includes(id)) {
    chain.push(id);
    id = groups.get(id)!.parent;
  }
  return chain.reverse();
}

/** Two header plans by value, so a change that moves no group cell stops there. */
export function sameHeaderPlan(a: HeaderPlan, b: HeaderPlan): boolean {
  return (
    a.rowCount === b.rowCount && a.groupRows.every((row, index) => sameRow(row, b.groupRows[index]))
  );
}

/** Group row `row` (0 is header row 1): the runs of columns that share a group and a side. */
function groupRow(
  input: HeaderPlanInput,
  chains: readonly (readonly string[])[],
  row: number,
  fragments: Map<string, number>,
): readonly GroupRowItem[] {
  const items: GroupRowItem[] = [];
  let first = 0;
  input.columns.forEach((column, index) => {
    const next = input.columns[index + 1];
    const groupId = chains[index][row];
    const endsRun = !next || next.side !== column.side || chains[index + 1][row] !== groupId;
    if (endsRun) {
      items.push(itemOf(input, groupId, first, index + 1 - first, column.side, fragments));
      first = index + 1;
    }
  });
  return items;
}

function itemOf(
  input: HeaderPlanInput,
  groupId: string | undefined,
  firstColumn: number,
  span: number,
  side: WjGridPin,
  fragments: Map<string, number>,
): GroupRowItem {
  if (groupId === undefined) {
    return { kind: 'spacer', firstColumn, span, side };
  }
  const ordinal = fragments.get(groupId) ?? 0;
  fragments.set(groupId, ordinal + 1);
  return {
    kind: 'group',
    groupId,
    header: input.groups.get(groupId)!.header,
    key: `${groupId}#${ordinal}`,
    firstColumn,
    span,
    side,
    expanded: input.expanded?.get(groupId) ?? null,
  };
}

function sameRow(a: readonly GroupRowItem[], b: readonly GroupRowItem[]): boolean {
  return a.length === b.length && a.every((item, index) => sameItem(item, b[index]));
}

function sameItem(a: GroupRowItem, b: GroupRowItem): boolean {
  if (a.kind !== b.kind || a.firstColumn !== b.firstColumn || a.span !== b.span) {
    return false;
  }
  if (a.side !== b.side) {
    return false;
  }
  return a.kind === 'spacer' || (b.kind === 'group' && sameGroupCell(a, b));
}

function sameGroupCell(a: GroupCell, b: GroupCell): boolean {
  return a.key === b.key && a.header === b.header && a.expanded === b.expanded;
}
