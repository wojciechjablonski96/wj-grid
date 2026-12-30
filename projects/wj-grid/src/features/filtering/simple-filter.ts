import { allowedKeys } from '../../core/logic/filter-rows';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter, WjGridFilterOperator } from '../../core/model/wj-grid-filter';
import { type DraftOperand, type DraftReading, draftOf, emptyRow, readDraft } from './filter-draft';

/** The operator of the filter row's field (#273, D12); a `boolean` column has a list instead. */
export function simpleOperatorOf(type: WjGridColumnType): WjGridFilterOperator {
  return type === 'text' ? 'contains' : 'equals';
}

/** The options of the list of a `boolean` column after "All", each with the key of its set. */
export const BOOLEAN_CHOICES = ['true', 'false', 'blank'] as const;

export type BooleanChoice = (typeof BOOLEAN_CHOICES)[number];

/** What the control shows for a filter, `''` for none; `null` for one that only the dialog shows. */
export function simpleTextOf(
  filter: WjGridColumnFilter | null,
  type: WjGridColumnType,
): string | null {
  if (filter === null) {
    return '';
  }
  if (type === 'boolean') {
    return choiceOf(filter.values);
  }
  const { rows } = draftOf(filter, type);
  const isSimple =
    !allowedKeys(filter) && rows.length === 1 && rows[0].operator === simpleOperatorOf(type);
  return isSimple ? rows[0].value.text : null;
}

function choiceOf(values: WjGridColumnFilter['values']): string | null {
  if (values?.length !== 1) {
    return null;
  }
  const choice = values[0] ?? 'blank';
  return BOOLEAN_CHOICES.includes(choice as BooleanChoice) ? choice : null;
}

/** What the control asks for: a filter, `null` for none, or the problem of a value. */
export function readSimple(
  operand: DraftOperand,
  type: WjGridColumnType,
  fold: (text: string) => string,
): { readonly filter: WjGridColumnFilter | null; readonly problem?: never } | ProblemReading {
  if (type === 'boolean') {
    const { text } = operand;
    return { filter: text === '' ? null : { values: [text === 'blank' ? null : text] } };
  }
  const row = { ...emptyRow(0, type), operator: simpleOperatorOf(type), value: operand };
  return readDraft({ rows: [row], join: 'and' }, type, fold);
}

type ProblemReading = Extract<DraftReading, { readonly problem: object }>;

/** The first year a date field filters by while it is typed: 0202 is on the way to 2026. */
const FIRST_TYPED_YEAR = 1000;

/** Whether a date field may still be on its way to another year. */
export function isYearUnfinished(text: string): boolean {
  return text !== '' && Number.parseInt(text, 10) < FIRST_TYPED_YEAR;
}
