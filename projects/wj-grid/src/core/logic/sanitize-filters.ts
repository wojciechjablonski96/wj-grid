import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../model/wj-grid-combined-filter';
import type {
  WjGridColumnFilter,
  WjGridFilterCondition,
  WjGridFilters,
} from '../model/wj-grid-filter';
import { MAX_COMBINED_LEVELS } from './combined-filter';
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
    const keys = rightItems(values, keyOf, (index) => `${path}.values.${index}`, dropped);
    return keys && { values: keys };
  }
  if (!Array.isArray(conditions) || values !== undefined) {
    return null;
  }
  const pathOf = (index: number): string => `${path}.conditions.${index}`;
  const kept = rightItems(conditions, conditionOf, pathOf, dropped);
  if (join === 'and' || join === 'or') {
    return kept && { conditions: kept, join };
  }
  if (join !== undefined) {
    dropped.push(`${path}.join`);
  }
  return kept && { conditions: kept };
}

/**
 * The filter across columns in `raw`, by the rules of {@link sanitizeFilters} (#787, D11). A root
 * that is no group gives `null`; a group is dropped only without a list of items or below the last
 * level (D6), and one with a wrong `join` is read as `'and'`, so the user finds its conditions. The
 * keys of an object are always written in the same order: equal filters are the same data.
 */
export function sanitizeCombinedFilter(
  raw: unknown,
  path = 'combinedFilter',
  dropped: string[] = [],
): WjGridCombinedFilter | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const filter = isPlainObject(raw) ? combinedGroupOf(raw, 1, path, dropped) : undefined;
  if (!filter) {
    dropped.push(path);
  }
  return filter ?? null;
}

function combinedGroupOf(
  { join, items }: Readonly<Record<string, unknown>>,
  level: number,
  path: string,
  dropped: string[],
): WjGridCombinedFilter | undefined {
  if (!Array.isArray(items) || level > MAX_COMBINED_LEVELS) {
    return undefined;
  }
  const isRightJoin = join === 'and' || join === 'or';
  if (!isRightJoin) {
    dropped.push(`${path}.join`);
  }
  const kept = rightItems(
    items,
    (item, itemPath) => combinedItemOf(item, level + 1, itemPath, dropped),
    (index) => `${path}.items[${index}]`,
    dropped,
  );
  return { join: isRightJoin ? join : 'and', items: kept ?? [] };
}

/** The item, a group when it has `items`; `level` is that of the group it would be. */
function combinedItemOf(
  raw: unknown,
  level: number,
  path: string,
  dropped: string[],
): WjGridCombinedFilterItem | undefined {
  if (!isPlainObject(raw)) {
    return undefined;
  }
  return raw['items'] === undefined
    ? combinedConditionOf(raw, path, dropped)
    : combinedGroupOf(raw, level, path, dropped);
}

function combinedConditionOf(
  raw: Readonly<Record<string, unknown>>,
  path: string,
  dropped: string[],
): WjGridCombinedCondition | undefined {
  const { columnId, operator, values } = raw;
  if (typeof columnId !== 'string') {
    return undefined;
  }
  if (values === undefined) {
    const condition = conditionOf(raw);
    return condition && { columnId, ...condition };
  }
  if (!Array.isArray(values) || operator !== undefined) {
    return undefined;
  }
  const keys = rightItems(values, keyOf, (index) => `${path}.values[${index}]`, dropped);
  return keys ? { columnId, values: keys } : undefined;
}

/** What `read` gives for the items that are right, or `null` when there were some and none is. */
function rightItems<V>(
  items: readonly unknown[],
  read: (item: unknown, path: string) => V | undefined,
  pathOf: (index: number) => string,
  dropped: string[],
): V[] | null {
  const kept: V[] = [];
  items.forEach((item, index) => {
    const path = pathOf(index);
    const right = read(item, path);
    if (right === undefined) {
      dropped.push(path);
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
