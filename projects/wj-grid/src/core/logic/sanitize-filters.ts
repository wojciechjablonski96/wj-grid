import type {
  WjGridColumnFilter,
  WjGridFilterCondition,
  WjGridFilters,
} from '../model/wj-grid-filter';
import { ORDER_OPERATORS, TEXT_OPERATORS } from './filter-rows';
import { isPlainObject } from './plain-object';

/**
 * The filters with the right shape in `raw`, saved data the app does not control; the paths of
 * the rest are added to `dropped` (#272, D10). A wrong condition or key drops only itself, and
 * the whole entry when nothing is left of it; an empty set is right, and matches no row. Whether
 * a condition fits its column is not known here. A condition keeps only the parts its operator has.
 */
export function sanitizeFilters(
  raw: unknown,
  path = 'filters',
  dropped: string[] = [],
): WjGridFilters {
  if (!isPlainObject(raw)) {
    return {};
  }
  const filters: Record<string, WjGridColumnFilter> = {};
  for (const [id, entry] of Object.entries(raw)) {
    const filter = filterOf(entry, `${path}.${id}`, dropped);
    if (filter) {
      filters[id] = filter;
    } else {
      dropped.push(`${path}.${id}`);
    }
  }
  return filters;
}

function filterOf(raw: unknown, path: string, dropped: string[]): WjGridColumnFilter | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const { conditions, values, join } = raw;
  if (Array.isArray(values) && conditions === undefined) {
    const keys = rightItems(values, keyOf, `${path}.values`, dropped);
    return keys && { values: keys };
  }
  if (!Array.isArray(conditions) || values !== undefined) {
    return null;
  }
  const kept = rightItems(conditions, conditionOf, `${path}.conditions`, dropped);
  if (join === 'and' || join === 'or') {
    return kept && { conditions: kept, join };
  }
  if (join !== undefined) {
    dropped.push(`${path}.join`);
  }
  return kept && { conditions: kept };
}

/** What `read` gives for the items that are right, or `null` when there were some and none is. */
function rightItems<V>(
  items: readonly unknown[],
  read: (item: unknown) => V | undefined,
  path: string,
  dropped: string[],
): V[] | null {
  const kept: V[] = [];
  items.forEach((item, index) => {
    const right = read(item);
    if (right === undefined) {
      dropped.push(`${path}.${index}`);
    } else {
      kept.push(right);
    }
  });
  return items.length > 0 && kept.length === 0 ? null : kept;
}

/** The key of a value, `null` for a blank one; `undefined` when it is none. */
function keyOf(raw: unknown): string | null | undefined {
  return raw === null || typeof raw === 'string' ? raw : undefined;
}

/** The condition with only the parts its operator has; `undefined` when it is none. */
function conditionOf(raw: unknown): WjGridFilterCondition | undefined {
  if (!isPlainObject(raw)) {
    return undefined;
  }
  const { operator, value, to } = raw;
  switch (operator) {
    case 'blank':
    case 'notBlank':
      return { operator };
    case 'between':
      return isOperand(value) && isOperand(to) ? { operator, value, to } : undefined;
    default:
      return isComparison(operator) && isOperand(value)
        ? ({ operator, value } as WjGridFilterCondition)
        : undefined;
  }
}

function isComparison(operator: unknown): boolean {
  return (
    typeof operator === 'string' && (TEXT_OPERATORS.has(operator) || ORDER_OPERATORS.has(operator))
  );
}

function isOperand(value: unknown): value is string | number {
  return typeof value === 'string' || Number.isFinite(value);
}
