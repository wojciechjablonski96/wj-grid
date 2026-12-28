import type { WjGridColumnFilter, WjGridFilterCondition } from '@wojciechjablonski/grid-angular';

/** Whether a text that is never blank passes a column's filter: a set of values, or conditions. */
export function passesFilter(text: string, filter: WjGridColumnFilter | undefined): boolean {
  if (!filter) {
    return true;
  }
  if (filter.values) {
    return filter.values.includes(text);
  }
  const passes = (condition: WjGridFilterCondition): boolean => passesCondition(text, condition);
  return filter.join === 'or' ? filter.conditions.some(passes) : filter.conditions.every(passes);
}

/** As the grid does on its own rows, whatever the case. */
function passesCondition(text: string, condition: WjGridFilterCondition): boolean {
  const found = text.toLowerCase();
  const asked = 'value' in condition ? String(condition.value).toLowerCase() : '';
  switch (condition.operator) {
    case 'contains':
      return found.includes(asked);
    case 'notContains':
      return !found.includes(asked);
    case 'startsWith':
      return found.startsWith(asked);
    case 'endsWith':
      return found.endsWith(asked);
    case 'equals':
      return found === asked;
    case 'notEquals':
      return found !== asked;
    default:
      return condition.operator !== 'blank';
  }
}
