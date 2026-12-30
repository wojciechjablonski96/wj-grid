import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { toDate } from '../../core/logic/to-date';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter, WjGridFilterCondition } from '../../core/model/wj-grid-filter';

/**
 * A filter that takes effect, in words (#273, D3): "contains “ann” or is blank", "3 values", or
 * both (#884, D9). A set holds keys, so it is told by its size, except for a `boolean` column,
 * whose keys have a text.
 */
export function filterText(
  filter: WjGridColumnFilter,
  type: WjGridColumnType,
  locale: string,
  texts: WjGridTexts,
): string {
  if (filter.values) {
    return valuesText(filter.values, type, texts);
  }
  const operandText = operandFormat(type, locale);
  const conditions = filter.conditions.map((condition) =>
    conditionText(condition, type, texts, operandText),
  );
  const words = joinedText(conditions, filter.join ?? 'and', texts);
  return filter.andValues
    ? texts.filterBoth(words, valuesText(filter.andValues, type, texts))
    : words;
}

/** The text of a key of a set that no row has: only a `boolean` and a day have one of their own. */
export function keyFormat(
  type: WjGridColumnType,
  locale: string,
  texts: WjGridTexts,
): (key: string) => string {
  switch (type) {
    case 'boolean':
      return (key) => ({ true: texts.yes, false: texts.no })[key] ?? key;
    case 'date':
      return operandFormat(type, locale);
    default:
      return (key) => key;
  }
}

/** Conditions in words as one sentence; one alone has no join. */
export function joinedText(
  parts: readonly string[],
  join: 'and' | 'or',
  texts: WjGridTexts,
): string {
  return parts.length === 1 ? parts[0] : texts.filterJoined(parts, join);
}

function valuesText(
  values: readonly (string | null)[],
  type: WjGridColumnType,
  texts: WjGridTexts,
): string {
  const names = new Map<string | null, string>([
    ['true', texts.yes],
    ['false', texts.no],
    [null, texts.filterCondition('blank', type, '', '')],
  ]);
  const hasNames = type === 'boolean' && values.length > 0 && values.every((key) => names.has(key));
  return hasNames
    ? joinedText(
        values.map((key) => names.get(key)!),
        'or',
        texts,
      )
    : texts.filterValues(values.length);
}

function conditionText(
  condition: WjGridFilterCondition,
  type: WjGridColumnType,
  texts: WjGridTexts,
  operandText: (operand: string | number) => string,
): string {
  switch (condition.operator) {
    case 'blank':
    case 'notBlank':
      return texts.filterCondition(condition.operator, type, '', '');
    case 'between': {
      const { value, to } = condition;
      const [low, high] = value <= to ? [value, to] : [to, value];
      return texts.filterCondition('between', type, operandText(low), operandText(high));
    }
    default:
      return texts.filterCondition(condition.operator, type, operandText(condition.value), '');
  }
}

/** Numbers and days as the locale writes them; a number with all its digits, as it filters. */
function operandFormat(
  type: WjGridColumnType,
  locale: string,
): (operand: string | number) => string {
  if (type === 'date') {
    const days = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
    return (operand) => {
      const day = toDate(operand);
      return day ? days.format(day) : String(operand);
    };
  }
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  return (operand) => (typeof operand === 'number' ? numbers.format(operand) : operand);
}
