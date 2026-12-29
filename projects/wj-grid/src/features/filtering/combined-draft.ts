import {
  columnFilterOf,
  combinedConditions,
  isCombinedGroup,
} from '../../core/logic/combined-filter';
import { conditionFit, effectiveFilter } from '../../core/logic/filter-rows';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../../core/model/wj-grid-combined-filter';
import { type ConditionDraft, type DraftProblem, emptyRow, readRow, rowOf } from './filter-draft';

/* The filter across columns as the user is writing it (#787, D9): pure, one new tree per change. */

/** What the one list of a `boolean` column asks; `''` is any value. */
export type BooleanChoice = '' | 'true' | 'false' | 'blank' | 'notBlank';

/** A group of the draft. */
export interface GroupItem {
  readonly kind: 'group';
  /** Which item it is in the whole tree, whatever its place. */
  readonly key: number;
  readonly join: 'and' | 'or';
  readonly items: readonly CombinedDraftItem[];
}

/** A condition that the controls can show. */
export interface ConditionItem {
  readonly kind: 'condition';
  readonly key: number;
  /** `''` until the user chooses one. */
  readonly columnId: string;
  /** The type of the column, `null` without one. */
  readonly type: WjGridColumnType | null;
  /** The operator and the fields; `null` without a column, and for a `boolean` one. */
  readonly row: ConditionDraft | null;
  readonly choice: BooleanChoice;
  /** What was entered for the columns of other types, to find it again. */
  readonly otherRows: Readonly<Partial<Record<WjGridColumnType, ConditionDraft>>>;
  /** What it was when the dialog opened, `null` for a new one. */
  readonly origin: ConditionOrigin | null;
}

/** What the user entered for the column of a condition. */
type ConditionEntry = Pick<ConditionItem, 'row' | 'choice'>;

interface ConditionOrigin extends ConditionEntry {
  readonly condition: WjGridCombinedCondition;
  readonly hasEffect: boolean;
}

/** A condition that the controls cannot show: the user reads it, and can only remove it. */
export interface KeptItem {
  readonly kind: 'kept';
  readonly key: number;
  readonly condition: WjGridCombinedCondition;
  readonly hasEffect: boolean;
}

export type CombinedDraftItem = GroupItem | ConditionItem | KeptItem;

/** The outermost group, with the key of the next new item: a key is never used twice. */
export interface CombinedDraft extends GroupItem {
  readonly nextKey: number;
}

/** A draft as a filter, `null` when it asks nothing; or its first problem. */
export type CombinedDraftReading =
  | { readonly filter: WjGridCombinedFilter | null; readonly problem?: never }
  | { readonly problem: DraftProblem };

type GroupReading =
  | { readonly group: WjGridCombinedFilter | null; readonly problem?: never }
  | { readonly problem: DraftProblem };

type ItemReading =
  | { readonly item: WjGridCombinedFilterItem | null; readonly problem?: never }
  | { readonly problem: DraftProblem };

/**
 * The draft of a filter of the right shape, given the types of the columns that filter. One without
 * conditions opens with an empty one.
 */
export function openCombinedDraft(
  filter: WjGridCombinedFilter | null,
  types: ReadonlyMap<string, WjGridColumnType>,
  fold: (text: string) => string,
): CombinedDraft {
  let nextKey = 0;
  const open = (item: WjGridCombinedFilterItem): CombinedDraftItem => {
    const key = nextKey++;
    return isCombinedGroup(item)
      ? { kind: 'group', key, join: item.join, items: item.items.map(open) }
      : openCondition(item, key, types.get(item.columnId), fold);
  };
  const key = nextKey++;
  const items =
    filter && combinedConditions(filter).length > 0
      ? filter.items.map(open)
      : [emptyCondition(nextKey++)];
  return { kind: 'group', key, join: filter?.join ?? 'and', items, nextKey };
}

function openCondition(
  condition: WjGridCombinedCondition,
  key: number,
  type: WjGridColumnType | undefined,
  fold: (text: string) => string,
): ConditionItem | KeptItem {
  const hasEffect = !!type && effectiveFilter(columnFilterOf(condition), type, fold) !== null;
  const entry = type ? entryOf(condition, key, type, fold) : null;
  if (!type || !entry) {
    return { kind: 'kept', key, condition, hasEffect };
  }
  const { columnId } = condition;
  return {
    ...emptyCondition(key),
    columnId,
    type,
    ...entry,
    origin: { condition, ...entry, hasEffect },
  };
}

/** What the controls show of a condition, `null` when they cannot show it. */
function entryOf(
  condition: WjGridCombinedCondition,
  key: number,
  type: WjGridColumnType,
  fold: (text: string) => string,
): ConditionEntry | null {
  if (type === 'boolean') {
    const choice = choiceOf(condition);
    return choice === '' ? null : { row: null, choice };
  }
  if ('values' in condition || conditionFit(condition, type, fold) === 'wrong') {
    return null;
  }
  const row = rowOf(condition, key);
  return canFieldsHold(row, type) ? { row, choice: '' } : null;
}

/** The browser drops line breaks and the year 0 from a field: Apply would write another value. */
function canFieldsHold({ value, to }: ConditionDraft, type: WjGridColumnType): boolean {
  const dropped = type === 'date' ? /^0000/ : /[\r\n]/;
  return !dropped.test(value.text) && !dropped.test(to.text);
}

/** The choice that says a condition on a `boolean` column; `''` when none does. */
function choiceOf(condition: WjGridCombinedCondition): BooleanChoice {
  if (!('values' in condition)) {
    const { operator } = condition;
    return operator === 'blank' || operator === 'notBlank' ? operator : '';
  }
  const [value, ...others] = condition.values;
  if (others.length > 0) {
    return '';
  }
  if (value === null) {
    return 'blank';
  }
  return value === 'true' || value === 'false' ? value : '';
}

function emptyCondition(key: number): ConditionItem {
  return {
    kind: 'condition',
    key,
    columnId: '',
    type: null,
    row: null,
    choice: '',
    otherRows: {},
    origin: null,
  };
}

/** Whether a condition is as it was in the model, and does nothing there. */
export function hasNoEffect(item: CombinedDraftItem): boolean {
  switch (item.kind) {
    case 'group':
      return false;
    case 'kept':
      return !item.hasEffect;
    case 'condition':
      return isAsOpened(item) && !item.origin.hasEffect;
  }
}

function isAsOpened(item: ConditionItem): item is ConditionItem & { origin: ConditionOrigin } {
  const { origin, columnId, choice, row } = item;
  return (
    origin !== null &&
    columnId === origin.condition.columnId &&
    choice === origin.choice &&
    isSame(row, origin.row)
  );
}

function isSame(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Whether two drafts show the same: the rows put aside for other types do not count. */
export function isSameCombinedDraft(a: CombinedDraft, b: CombinedDraft): boolean {
  return a.join === b.join && isSame(shownItems(a), shownItems(b));
}

function shownItems({ items }: GroupItem): readonly unknown[] {
  return items.map((item) => {
    switch (item.kind) {
      case 'group':
        return { ...item, items: shownItems(item) };
      case 'kept':
        return item;
      case 'condition':
        return { ...item, otherRows: null };
    }
  });
}

/** Adds an empty condition at the end of a group. */
export function addCondition(draft: CombinedDraft, groupKey: number): CombinedDraft {
  const { nextKey } = draft;
  return { ...addItem(draft, groupKey, emptyCondition(nextKey)), nextKey: nextKey + 1 };
}

/** Adds a group with an empty condition at the end of another. */
export function addGroup(draft: CombinedDraft, groupKey: number): CombinedDraft {
  const { nextKey } = draft;
  const items = [emptyCondition(nextKey + 1)];
  const group: GroupItem = { kind: 'group', key: nextKey, join: 'and', items };
  return { ...addItem(draft, groupKey, group), nextKey: nextKey + 2 };
}

function addItem(draft: CombinedDraft, groupKey: number, item: CombinedDraftItem): CombinedDraft {
  return changeGroup(draft, groupKey, ({ items }) => ({ items: [...items, item] }));
}

export function setJoin(draft: CombinedDraft, groupKey: number, join: 'and' | 'or'): CombinedDraft {
  return changeGroup(draft, groupKey, () => ({ join }));
}

export function removeItem(draft: CombinedDraft, key: number): CombinedDraft {
  const parent = parentOf(draft, key);
  return parent
    ? changeGroup(draft, parent.key, ({ items }) => ({
        items: items.filter((item) => item.key !== key),
      }))
    : draft;
}

/** Sets what is entered in the row of a condition, found by the row's own key. */
export function setRow(draft: CombinedDraft, row: ConditionDraft): CombinedDraft {
  return changeCondition(draft, row.key, () => ({ row }));
}

export function setChoice(draft: CombinedDraft, key: number, choice: BooleanChoice): CombinedDraft {
  return changeCondition(draft, key, () => ({ choice }));
}

/**
 * Gives a condition another column, `''` with no type for none. What was entered stays for a column
 * of the same type, and is found again after one of another type.
 */
export function chooseColumn(
  draft: CombinedDraft,
  key: number,
  columnId: string,
  type: WjGridColumnType | null,
): CombinedDraft {
  return changeCondition(draft, key, (item) => {
    const otherRows =
      item.type && item.row ? { ...item.otherRows, [item.type]: item.row } : item.otherRows;
    const hasRow = type !== null && type !== 'boolean';
    const row = hasRow ? (otherRows[type] ?? emptyRow(key, type)) : null;
    return { columnId, type, row, otherRows };
  });
}

/** The key of the item before another in its group, else of the one after; `null` without both. */
export function neighbourOf(draft: CombinedDraft, key: number): number | null {
  const items = parentOf(draft, key)?.items ?? [];
  const index = items.findIndex((item) => item.key === key);
  return (items[index - 1] ?? items[index + 1])?.key ?? null;
}

/** The group that holds an item. */
export function parentOf(group: GroupItem, key: number): GroupItem | null {
  if (group.items.some((item) => item.key === key)) {
    return group;
  }
  for (const item of group.items) {
    const parent = item.kind === 'group' ? parentOf(item, key) : null;
    if (parent) {
      return parent;
    }
  }
  return null;
}

function changeGroup<G extends GroupItem>(
  group: G,
  key: number,
  change: (group: GroupItem) => Partial<GroupItem>,
): G {
  if (group.key === key) {
    return { ...group, ...change(group) };
  }
  const items = group.items.map((item) =>
    item.kind === 'group' ? changeGroup(item, key, change) : item,
  );
  return { ...group, items };
}

function changeCondition<G extends GroupItem>(
  group: G,
  key: number,
  change: (item: ConditionItem) => Partial<ConditionItem>,
): G {
  const items = group.items.map((item) => {
    if (item.kind === 'group') {
      return changeCondition(item, key, change);
    }
    return item.kind === 'condition' && item.key === key ? { ...item, ...change(item) } : item;
  });
  return { ...group, items };
}

/**
 * Reads a draft. What the user did not change is written as it was; a condition with nothing
 * entered is left out, and a group without items; a half-filled condition is a problem.
 */
export function readCombinedDraft(
  draft: CombinedDraft,
  fold: (text: string) => string,
): CombinedDraftReading {
  const reading = readGroup(draft, fold);
  return reading.problem ? reading : { filter: reading.group };
}

function readGroup({ join, items }: GroupItem, fold: (text: string) => string): GroupReading {
  const read: WjGridCombinedFilterItem[] = [];
  for (const each of items) {
    const reading = readItem(each, fold);
    if (reading.problem) {
      return reading;
    }
    if (reading.item) {
      read.push(reading.item);
    }
  }
  return { group: read.length > 0 ? { join, items: read } : null };
}

function readItem(item: CombinedDraftItem, fold: (text: string) => string): ItemReading {
  switch (item.kind) {
    case 'group': {
      const reading = readGroup(item, fold);
      return reading.problem ? reading : { item: reading.group };
    }
    case 'kept':
      return { item: item.condition };
    case 'condition':
      return isAsOpened(item) ? { item: item.origin.condition } : readCondition(item, fold);
  }
}

function readCondition(
  { columnId, type, row, choice }: ConditionItem,
  fold: (text: string) => string,
): ItemReading {
  if (type === 'boolean') {
    return { item: choiceCondition(columnId, choice) };
  }
  if (!type || !row) {
    return { item: null };
  }
  const reading = readRow(row, type, fold);
  if (reading.problem) {
    return reading;
  }
  return { item: reading.condition && { columnId, ...reading.condition } };
}

function choiceCondition(columnId: string, choice: BooleanChoice): WjGridCombinedCondition | null {
  switch (choice) {
    case '':
      return null;
    case 'blank':
    case 'notBlank':
      return { columnId, operator: choice };
    default:
      return { columnId, values: [choice] };
  }
}
