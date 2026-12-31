import { conditionFit } from '../logic/filter-rows';
import { isSameFilter } from '../logic/same-filter';
import type { WjGridColumnFilter, WjGridFilterCondition } from '../model/wj-grid-filter';
import { AnswerChecks } from './answer-checks';
import type { FieldKind, FilterBranch } from './filter-branches';

/** An item of the filters of an answer. */
export type FilterItem = Readonly<Record<string, unknown>>;

/** What a filter is read with. */
export interface FilterReading {
  readonly branches: readonly FilterBranch[];
  /** `textFold` of the language of the grid. */
  readonly fold: (text: string) => string;
}

/** The operators that a list of texts must all pass, as "none of them" does. */
const NEGATIVE = ['notContains', 'notEquals'];

/** The filter that an item asks for on its column, `undefined` when something in it is wrong. */
export function filterOfItem(
  item: FilterItem,
  columnId: string,
  place: string,
  { branches, fold }: FilterReading,
  checks: AnswerChecks,
): WjGridColumnFilter | undefined {
  const ofColumn = branches.filter(({ columnIds }) => columnIds.includes(columnId));
  const operators = ofColumn.flatMap((branch) => branch.operators);
  const operator = checks.name(item['operator'], operators, `${place}.operator`);
  const branch = ofColumn.find(
    (each) => operator !== undefined && each.operators.includes(operator),
  );
  if (operator === undefined || !branch) {
    return undefined;
  }
  const before = checks.problems.length;
  const fields = Object.entries(branch.fields).map(([name, kind]) => [
    name,
    fieldValue(item[name], kind, `${place}.${name}`, { keys: branch.keys, fold, checks }),
  ]);
  checks.noOthers(item, ['columnId', 'operator', ...Object.keys(branch.fields)], place);
  return checks.problems.length === before
    ? filterOf(operator, Object.fromEntries(fields))
    : undefined;
}

/**
 * The item that asks for a filter, `null` when none does exactly (#894, D10): it is read back, so
 * what is written is what would be understood.
 */
export function itemOfFilter(
  columnId: string,
  filter: WjGridColumnFilter,
  reading: FilterReading,
): FilterItem | null {
  const ofColumn = reading.branches.filter(({ columnIds }) => columnIds.includes(columnId));
  const fields = filter.values
    ? valuesFields(filter.values, ofColumn)
    : conditionFields(filter.conditions, ofColumn);
  if (!fields) {
    return null;
  }
  const item = { columnId, ...fields };
  const read = filterOfItem(item, columnId, '', reading, new AnswerChecks());
  return read && isSameFilter(read, filter) ? item : null;
}

/** A filter from the fields of an item that are all right. */
function filterOf(operator: string, fields: FilterItem): WjGridColumnFilter {
  if (operator === 'is') {
    return { values: [String(fields['value'])] };
  }
  if (operator === 'oneOf') {
    return { values: fields['values'] as readonly string[] };
  }
  const texts = fields['values'] as readonly string[] | undefined;
  const conditions = (texts?.map((value) => ({ operator, value })) ?? [
    { operator, ...fields },
  ]) as readonly WjGridFilterCondition[];
  return conditions.length === 1
    ? { conditions }
    : { conditions, join: NEGATIVE.includes(operator) ? 'and' : 'or' };
}

/** How a field is read. */
interface FieldReading {
  readonly keys: readonly string[];
  readonly fold: (text: string) => string;
  readonly checks: AnswerChecks;
}

function fieldValue(
  value: unknown,
  kind: FieldKind,
  place: string,
  reading: FieldReading,
): unknown {
  const { checks, fold, keys } = reading;
  switch (kind) {
    case 'number':
      return checks.number(value, place);
    case 'day':
      return dayOf(value, place, reading);
    case 'flag':
      return checks.flag(value, place);
    case 'texts':
      return eachOf(value, place, checks, (text, at) => {
        const read = checks.text(text, at);
        if (read !== undefined && !fits({ operator: 'contains', value: read }, 'text', fold)) {
          checks.report(at, 'empty.');
        }
        return read;
      });
    case 'keys':
      return eachOf(value, place, checks, (key, at) => checks.name(key, keys, at));
  }
}

function dayOf(value: unknown, place: string, { checks, fold }: FieldReading): string | undefined {
  const day = checks.text(value, place);
  if (day !== undefined && !fits({ operator: 'equals', value: day }, 'date', fold)) {
    checks.report(place, `${JSON.stringify(day)} is not a day.`);
  }
  return day;
}

function fits(
  condition: WjGridFilterCondition,
  type: 'text' | 'date',
  fold: (text: string) => string,
): boolean {
  return conditionFit(condition, type, fold) === 'fits';
}

/** The values of a list, each once; an empty list says nothing. */
function eachOf(
  value: unknown,
  place: string,
  checks: AnswerChecks,
  read: (value: unknown, place: string) => string | undefined,
): readonly (string | undefined)[] | undefined {
  const list = checks.list(value, place);
  if (list?.length === 0) {
    checks.report(place, 'empty.');
  }
  return list && [...new Set(list.map((each, index) => read(each, `${place}.${index}`)))];
}

function valuesFields(
  values: readonly (string | null)[],
  branches: readonly FilterBranch[],
): FilterItem | null {
  if (branches.some(({ operators }) => operators.includes('oneOf'))) {
    return { operator: 'oneOf', values };
  }
  const isFlag = values.length === 1 && (values[0] === 'true' || values[0] === 'false');
  return isFlag ? { operator: 'is', value: values[0] === 'true' } : null;
}

/** Several conditions are several texts of one operator, or cannot be said. */
function conditionFields(
  conditions: readonly WjGridFilterCondition[],
  branches: readonly FilterBranch[],
): FilterItem | null {
  const operator = conditions[0]?.operator;
  const branch = branches.find(({ operators }) => operators.includes(operator));
  if (!branch || conditions.some((condition) => condition.operator !== operator)) {
    return null;
  }
  if (branch.fields['values']) {
    const values = conditions.map((condition) => ('value' in condition ? condition.value : null));
    return { operator, values };
  }
  return conditions.length === 1 ? { ...conditions[0] } : null;
}
