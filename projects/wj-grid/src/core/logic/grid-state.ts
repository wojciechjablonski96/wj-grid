import type { WjGridPin } from '../model/wj-grid-column-base';
import type { WjGridFilters } from '../model/wj-grid-filter';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { WjGridState } from '../model/wj-grid-state';
import { isPlainObject } from './plain-object';
import { sanitizeCalculatedColumns } from './sanitize-calculated-columns';
import { sanitizeCombinedFilter, sanitizeFilters } from './sanitize-filters';

/** A state with what had the right shape, and the paths of what was dropped. */
export interface SanitizedState {
  readonly state: WjGridState;
  /**
   * `'pinning'` for a whole field, `'widths.name'` or `'sort.2'` for one entry;
   * `'combinedFilter.items[0]'` for an item of the filter across columns.
   */
  readonly dropped: readonly string[];
}

const PINS: ReadonlySet<unknown> = new Set<WjGridPin>(['start', 'end', 'none']);

/**
 * Keeps what has the right shape in `value`, which may come from storage the app does not
 * control, and lists what it drops (#266, D6). Unknown ids are kept; widths are not clamped.
 */
export function sanitizeState(value: unknown): SanitizedState {
  const dropped: string[] = [];
  if (!isPlainObject(value)) {
    return { state: {}, dropped: value === undefined || value === null ? [] : ['state'] };
  }
  const state: Record<string, unknown> = {};
  const keep = <V>(field: keyof WjGridState, clean: (raw: unknown, path: string) => V | null) => {
    if (value[field] === undefined) {
      return;
    }
    const cleaned = clean(value[field], field);
    if (cleaned === null) {
      dropped.push(field);
    } else {
      state[field] = cleaned;
    }
  };
  keep('sort', (raw, path) => sortKeys(raw, path, dropped));
  keep('filters', (raw, path) => filtersOf(raw, path, dropped));
  // `null` is a right value here: no filter (#787, D11).
  const combinedFilter = sanitizeCombinedFilter(value['combinedFilter'], undefined, dropped);
  if (combinedFilter !== null || value['combinedFilter'] === null) {
    state['combinedFilter'] = combinedFilter;
  }
  keep('quickFilter', (raw) => (typeof raw === 'string' ? raw : null));
  keep('order', (raw, path) => uniqueStrings(raw, path, dropped));
  keep('widths', (raw, path) => recordOf(raw, path, dropped, isWidth));
  keep('visibility', (raw, path) => recordOf(raw, path, dropped, isBoolean));
  keep('pinning', (raw, path) => recordOf(raw, path, dropped, (pin) => PINS.has(pin)));
  keep('openColumnGroups', (raw, path) => recordOf(raw, path, dropped, isBoolean));
  keep('groupBy', (raw, path) => uniqueStrings(raw, path, dropped));
  keep('openRowGroups', (raw, path) => recordOf(raw, path, dropped, isBoolean));
  keep('calculatedColumns', (raw, path) => sanitizeCalculatedColumns(raw, path, dropped));
  return { state: state as WjGridState, dropped };
}

/** The keys with a string `columnId` and a known direction, the first of each column. */
function sortKeys(raw: unknown, path: string, dropped: string[]): WjGridSortKey[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const seen = new Set<string>();
  const keys: WjGridSortKey[] = [];
  raw.forEach((key: unknown, index) => {
    if (
      isPlainObject(key) &&
      typeof key['columnId'] === 'string' &&
      (key['direction'] === 'asc' || key['direction'] === 'desc') &&
      !seen.has(key['columnId'])
    ) {
      seen.add(key['columnId']);
      keys.push({ columnId: key['columnId'], direction: key['direction'] });
    } else {
      dropped.push(`${path}.${index}`);
    }
  });
  return keys;
}

function filtersOf(raw: unknown, path: string, dropped: string[]): WjGridFilters | null {
  return isPlainObject(raw) ? sanitizeFilters(raw, path, dropped) : null;
}

/** The strings of `raw`, the first of each. */
function uniqueStrings(raw: unknown, path: string, dropped: string[]): string[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const seen = new Set<string>();
  raw.forEach((id: unknown, index) => {
    if (typeof id === 'string' && !seen.has(id)) {
      seen.add(id);
    } else {
      dropped.push(`${path}.${index}`);
    }
  });
  return [...seen];
}

/** The entries of `raw` whose value passes `isValid`. */
function recordOf<V>(
  raw: unknown,
  path: string,
  dropped: string[],
  isValid: (value: unknown) => boolean,
): Readonly<Record<string, V>> | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const record: Record<string, V> = {};
  for (const [id, entry] of Object.entries(raw)) {
    if (isValid(entry)) {
      record[id] = entry as V;
    } else {
      dropped.push(`${path}.${id}`);
    }
  }
  return record;
}

function isBoolean(value: unknown): boolean {
  return typeof value === 'boolean';
}

function isWidth(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
