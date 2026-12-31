import type { DistinctValue } from '../../core/logic/distinct-values';
import { allowedKeys, conditionsAlone } from '../../core/logic/filter-rows';
import { isSameFilter } from '../../core/logic/same-filter';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter, WjGridConditionFilter } from '../../core/model/wj-grid-filter';
import type { FilterSubject } from './filter-dialog-state';
import {
  type DraftProblem,
  type DraftReading,
  type FilterDraft,
  isSameDraft,
  readDraft,
} from './filter-draft';
import { type CheckedKeys, areSameKeys, valueFilterOf } from './value-draft';

/** What the dialog edits: conditions, a set of values, or both (#884, D5). */
export type FilterKind = 'condition' | 'value' | 'both';

/** What the kinds of a dialog depend on. */
type KindSubject = Pick<FilterSubject, 'filter' | 'type' | 'valuesFrom' | 'canAskBoth'>;

/** The kinds a dialog offers: always the one of its filter, when it has both. */
export function kindsOf({ filter, type, valuesFrom, canAskBoth }: KindSubject): FilterKind[] {
  const hasList = valuesFrom !== 'nowhere';
  // A set of yes, no and blank says all that a condition on a boolean column can.
  const offersBoth = hasList && canAskBoth && type !== 'boolean';
  return [
    'condition',
    ...(hasList ? (['value'] as const) : []),
    ...(offersBoth || filter?.andValues ? (['both'] as const) : []),
  ];
}

/** What a dialog opens on: the kind of its filter, else the one that suits the type (#273, D10). */
export function kindOf({ filter, type, valuesFrom }: Omit<KindSubject, 'canAskBoth'>): FilterKind {
  if (filter?.andValues) {
    return 'both';
  }
  if (valuesFrom === 'nowhere') {
    return 'condition';
  }
  const isByValue = filter ? !!filter.values : type === 'boolean';
  return isByValue ? 'value' : 'condition';
}

/** What the dialog holds when the user presses Apply; a half that it does not show is `null`. */
export interface FilterQuestion {
  /** The filter that takes effect, as it was when the dialog opened. */
  readonly inForce: WjGridColumnFilter | null;
  readonly type: WjGridColumnType;
  readonly fold: (text: string) => string;
  readonly conditions: { readonly draft: FilterDraft; readonly first: FilterDraft } | null;
  readonly list: {
    readonly choices: readonly DistinctValue[];
    readonly checked: CheckedKeys;
    /** Every key checked at first since the dialog opened. */
    readonly first: CheckedKeys;
  } | null;
}

/** What Apply does: writes a filter, `null` to remove it, or shows what to correct. */
export type FilterAnswer =
  | { readonly filter: WjGridColumnFilter | null }
  | { readonly conditionProblem: DraftProblem }
  | { readonly needsValue: true };

type Keys = readonly (string | null)[];

/**
 * The rule of Apply (#884, D7). A half that the user did not change is that of the filter in force,
 * as it is; the others are read each by itself, and the first problem stops, the conditions first.
 * `null` when there is nothing to do.
 */
export function answerOf(question: FilterQuestion): FilterAnswer | null {
  const conditions = askedConditions(question);
  if (conditions.problem) {
    return { conditionProblem: conditions.problem };
  }
  const keys = askedKeys(question);
  if (keys === 'none checked') {
    return { needsValue: true };
  }
  const filter = joined(conditions.filter, keys);
  // Choosing another kind is not removing the filter: "Remove filter" does.
  const isOnlyHidden = filter === null && !showsHalfInForce(question);
  return isOnlyHidden || isSameFilter(filter, question.inForce) ? null : { filter };
}

function askedConditions({ inForce, type, fold, conditions }: FilterQuestion): DraftReading {
  if (!conditions) {
    return { filter: null };
  }
  const { draft, first } = conditions;
  return isSameDraft(draft, first)
    ? { filter: inForce?.conditions ? conditionsAlone(inForce) : null }
    : readDraft(draft, type, fold);
}

/** The set of the list, `null` when it asks nothing. */
function askedKeys({ inForce, list }: FilterQuestion): Keys | 'none checked' | null {
  if (!list) {
    return null;
  }
  const { choices, checked, first } = list;
  if (areSameKeys(checked, first)) {
    return allowedKeys(inForce) ?? null;
  }
  // Only what is listed counts: a checked value may be gone from what the app gives.
  return choices.some(({ key }) => checked.has(key))
    ? (valueFilterOf(choices, checked)?.values ?? null)
    : 'none checked';
}

function joined(
  filter: WjGridConditionFilter | null,
  keys: Keys | null,
): WjGridColumnFilter | null {
  if (!keys) {
    return filter;
  }
  return filter ? { ...filter, andValues: keys } : { values: keys };
}

function showsHalfInForce({ inForce, conditions, list }: FilterQuestion): boolean {
  return (!!conditions && !!inForce?.conditions) || (!!list && !!allowedKeys(inForce));
}
