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
 * a condition fits its column is not known here.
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
    const keys = rightItems(values, isKey, `${path}.values`, dropped);
    return keys && { values: keys };
  }
  if (!Array.isArray(conditions) || values !== undefined) {
    return null;
  }
  const kept = rightItems(conditions, isCondition, `${path}.conditions`, dropped);
  if (join === 'and' || join === 'or') {
    return kept && { conditions: kept, join };
  }
  if (join !== undefined) {
    dropped.push(`${path}.join`);
  }
  return kept && { conditions: kept };
}

/** The items that are right, or `null` when there were some and none is. */
function rightItems<V>(
  items: readonly unknown[],
  isRight: (item: unknown) => item is V,
  path: string,
  dropped: string[],
): V[] | null {
  const kept: V[] = [];
  items.forEach((item, index) => {
    if (isRight(item)) {
      kept.push(item);
    } else {
      dropped.push(`${path}.${index}`);
    }
  });
  return items.length > 0 && kept.length === 0 ? null : kept;
}

function isKey(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isCondition(value: unknown): value is WjGridFilterCondition {
  if (!isPlainObject(value)) {
    return false;
  }
  const { operator, value: asked, to } = value;
  switch (operator) {
    case 'blank':
    case 'notBlank':
      return true;
    case 'between':
      return isOperand(asked) && isOperand(to);
    default:
      return isComparison(operator) && isOperand(asked);
  }
}

function isComparison(operator: unknown): boolean {
  return (
    typeof operator === 'string' && (TEXT_OPERATORS.has(operator) || ORDER_OPERATORS.has(operator))
  );
}

function isOperand(value: unknown): boolean {
  return typeof value === 'string' || Number.isFinite(value);
}
