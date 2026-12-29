import { conditionFit } from '../../core/logic/filter-rows';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type {
  WjGridColumnFilter,
  WjGridConditionFilter,
  WjGridFilterCondition,
  WjGridFilterOperator,
} from '../../core/model/wj-grid-filter';

/** What a field holds: its text, and whether the browser cannot read it ("4e" as a number). */
export interface DraftOperand {
  readonly text: string;
  readonly isBad: boolean;
}

/** The field of an operand: `to` only for `between`. */
export type DraftEnd = 'value' | 'to';

/** One row of the dialog. */
export interface ConditionDraft {
  /** Which row it is, whatever its place. */
  readonly key: number;
  /** `''` asks nothing: how a row starts when every operator would be a condition by itself. */
  readonly operator: WjGridFilterOperator | '';
  readonly value: DraftOperand;
  readonly to: DraftOperand;
}

/** The conditions of the filter dialog as the user is writing them (#273, D8). */
export interface FilterDraft {
  readonly rows: readonly ConditionDraft[];
  readonly join: 'and' | 'or';
}

/** Why a draft cannot be applied: the field to correct, and whether it lacks a value. */
export interface DraftProblem {
  readonly key: number;
  readonly end: DraftEnd;
  readonly kind: 'missing' | 'invalid';
}

/** A draft as a filter, `null` when it asks nothing; or its first problem. */
export type DraftReading =
  | { readonly filter: WjGridConditionFilter | null; readonly problem?: never }
  | { readonly problem: DraftProblem };

/** One row as a condition, `null` when it asks nothing; or what is wrong with it. */
export type RowReading =
  | { readonly condition: WjGridFilterCondition | null; readonly problem?: never }
  | { readonly problem: DraftProblem };

const EMPTY: DraftOperand = { text: '', isBad: false };

const TEXT: readonly WjGridFilterOperator[] = [
  'contains',
  'notContains',
  'equals',
  'notEquals',
  'startsWith',
  'endsWith',
];

const ORDER: readonly WjGridFilterOperator[] = [
  'equals',
  'notEquals',
  'lessThan',
  'atMost',
  'greaterThan',
  'atLeast',
  'between',
];

const BLANK: readonly WjGridFilterOperator[] = ['blank', 'notBlank'];

const OPERATORS: Readonly<Record<WjGridColumnType, readonly (WjGridFilterOperator | '')[]>> = {
  text: [...TEXT, ...BLANK],
  number: [...ORDER, ...BLANK],
  date: [...ORDER, ...BLANK],
  boolean: ['', ...BLANK],
};

/** The operators offered for a column's type, the one a new row starts with first. */
export function operatorsOf(type: WjGridColumnType): readonly (WjGridFilterOperator | '')[] {
  return OPERATORS[type];
}

/** The fields an operator needs. */
export function endsOf(operator: WjGridFilterOperator | ''): readonly DraftEnd[] {
  if (operator === 'between') {
    return ['value', 'to'];
  }
  return operator === '' || BLANK.includes(operator) ? [] : ['value'];
}

export function emptyRow(key: number, type: WjGridColumnType): ConditionDraft {
  return { key, operator: operatorsOf(type)[0], value: EMPTY, to: EMPTY };
}

/** The draft of a filter that takes effect; one empty row for a set, and without a filter. */
export function draftOf(filter: WjGridColumnFilter | null, type: WjGridColumnType): FilterDraft {
  const conditions = filter?.conditions ?? [];
  return {
    rows:
      conditions.length > 0
        ? conditions.map((condition, index) => rowOf(condition, index))
        : [emptyRow(0, type)],
    join: filter?.conditions ? (filter.join ?? 'and') : 'and',
  };
}

/** The row that shows a condition. */
export function rowOf(condition: WjGridFilterCondition, key: number): ConditionDraft {
  return {
    key,
    operator: condition.operator,
    value: 'value' in condition ? operandOf(condition.value) : EMPTY,
    to: 'to' in condition ? operandOf(condition.to) : EMPTY,
  };
}

function operandOf(value: string | number): DraftOperand {
  return { text: String(value), isBad: false };
}

export function isSameDraft(a: FilterDraft, b: FilterDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Reads a draft: rows with nothing entered are left out, a half-filled one is a problem. */
export function readDraft(
  draft: FilterDraft,
  type: WjGridColumnType,
  fold: (text: string) => string,
): DraftReading {
  const conditions: WjGridFilterCondition[] = [];
  for (const row of draft.rows) {
    const reading = readRow(row, type, fold);
    if (reading.problem) {
      return reading;
    }
    if (reading.condition) {
      conditions.push(reading.condition);
    }
  }
  if (conditions.length === 0) {
    return { filter: null };
  }
  const isEither = draft.join === 'or' && conditions.length > 1;
  return { filter: isEither ? { conditions, join: 'or' } : { conditions } };
}

/** Reads one row; its problem is that of the first field to correct. */
export function readRow(
  row: ConditionDraft,
  type: WjGridColumnType,
  fold: (text: string) => string,
): RowReading {
  const ends = endsOf(row.operator);
  const isUntouched = ends.length > 0 && ends.every((end) => isEmpty(row[end]));
  if (row.operator === '' || isUntouched) {
    return { condition: null };
  }
  for (const end of ends) {
    const kind = problemOf(row[end], row.operator, type, fold);
    if (kind) {
      return { problem: { key: row.key, end, kind } };
    }
  }
  return { condition: conditionOf(row, type) };
}

function isEmpty({ text, isBad }: DraftOperand): boolean {
  return text === '' && !isBad;
}

function problemOf(
  operand: DraftOperand,
  operator: WjGridFilterOperator,
  type: WjGridColumnType,
  fold: (text: string) => string,
): DraftProblem['kind'] | null {
  if (operand.isBad) {
    return 'invalid';
  }
  // Each end by itself, so the message goes to the field to correct.
  const single = operator === 'between' ? 'equals' : operator;
  const value = readOperand(operand, type);
  const fit = conditionFit({ operator: single, value } as WjGridFilterCondition, type, fold);
  if (fit === 'fits') {
    return null;
  }
  return fit === 'unfinished' ? 'missing' : 'invalid';
}

function conditionOf(row: ConditionDraft, type: WjGridColumnType): WjGridFilterCondition {
  const operands = Object.fromEntries(
    endsOf(row.operator).map((end) => [end, readOperand(row[end], type)]),
  );
  return { operator: row.operator, ...operands } as WjGridFilterCondition;
}

/** What a number or a text field asks for; an empty number is `NaN`, not the 0 of `Number('')`. */
function readOperand({ text }: DraftOperand, type: WjGridColumnType): string | number {
  if (type !== 'number') {
    return text;
  }
  return text.trim() === '' ? Number.NaN : Number(text);
}
