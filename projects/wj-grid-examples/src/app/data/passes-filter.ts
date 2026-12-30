import type {
  WjGridColumnFilter,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
  WjGridFilterCondition,
} from '@wojciechjablonski/grid-angular';

/** A text, a number, or a day as `YYYY-MM-DD`; never blank. */
type Value = string | number;

/** Whether a row passes the filter across its columns: a condition, or a group that has others. */
export function passesCombinedFilter(row: object, filter: WjGridCombinedFilter | null): boolean {
  const passes = (item: WjGridCombinedFilterItem): boolean => {
    if ('items' in item) {
      return item.join === 'or' ? item.items.some(passes) : item.items.every(passes);
    }
    const value = row[item.columnId as keyof typeof row] as Value;
    return passesFilter(value, 'values' in item ? item : { conditions: [item] });
  };
  return !filter || passes(filter);
}

/** Whether a value passes the filter of its column: a set of values, conditions, or both. */
export function passesFilter(value: Value, filter: WjGridColumnFilter | undefined): boolean {
  if (!filter) {
    return true;
  }
  if (filter.values) {
    return filter.values.includes(String(value));
  }
  const passes = (condition: WjGridFilterCondition): boolean => passesCondition(value, condition);
  const { conditions, join, andValues } = filter;
  return (
    (join === 'or' ? conditions.some(passes) : conditions.every(passes)) &&
    (!andValues || andValues.includes(String(value)))
  );
}

/** As the grid does on its own rows, whatever the case. The grid ignores accents too. */
function passesCondition(value: Value, condition: WjGridFilterCondition): boolean {
  const found = folded(value);
  const text = String(found);
  const asked = 'value' in condition ? folded(condition.value) : '';
  switch (condition.operator) {
    case 'contains':
      return text.includes(String(asked));
    case 'notContains':
      return !text.includes(String(asked));
    case 'startsWith':
      return text.startsWith(String(asked));
    case 'endsWith':
      return text.endsWith(String(asked));
    case 'equals':
      return found === asked;
    case 'notEquals':
      return found !== asked;
    case 'lessThan':
      return found < asked;
    case 'atMost':
      return found <= asked;
    case 'greaterThan':
      return found > asked;
    case 'atLeast':
      return found >= asked;
    case 'between':
      return isBetween(found, asked, condition.to);
    default:
      return condition.operator === 'notBlank';
  }
}

const folded = (value: Value): Value => (typeof value === 'string' ? value.toLowerCase() : value);

/** Both ends included, in either order. */
const isBetween = (value: Value, one: Value, other: Value): boolean =>
  one <= other ? one <= value && value <= other : other <= value && value <= one;
