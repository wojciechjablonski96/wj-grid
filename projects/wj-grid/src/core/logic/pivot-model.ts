import type { WjGridPivot, WjGridPivotValue } from '../model/wj-grid-pivot';
import { isAggregateName } from './aggregate-names';
import { isPlainObject } from './plain-object';
import { uniqueStrings } from './unique-strings';

/**
 * The pivot in `raw`, which may come from storage the app does not control; `null` when it is no
 * object. `dropped` gets the path of each part that is left out (#888, D1). Ids that the grid does
 * not have stay: their columns may come later.
 */
export function sanitizePivot(raw: unknown, path = '', dropped: string[] = []): WjGridPivot | null {
  if (!isPlainObject(raw)) {
    if (raw !== null && raw !== undefined) {
      dropped.push(path);
    }
    return null;
  }
  return {
    columns: listOf(raw['columns'], `${path}.columns`, dropped, uniqueStrings),
    values: listOf(raw['values'], `${path}.values`, dropped, valuesOf),
  };
}

/** A list that `clean` makes; empty, and dropped, when `raw` is none. */
function listOf<V>(
  raw: unknown,
  path: string,
  dropped: string[],
  clean: (raw: unknown, path: string, dropped: string[]) => V[] | null,
): V[] {
  const list = raw === undefined ? [] : clean(raw, path, dropped);
  if (list === null) {
    dropped.push(path);
  }
  return list ?? [];
}

/** The values with a column, the first of each with the same total. */
function valuesOf(raw: unknown, path: string, dropped: string[]): WjGridPivotValue[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const byMeaning = new Map<string, WjGridPivotValue>();
  raw.forEach((entry: unknown, index) => {
    const value = valueOf(entry, `${path}.${index}`, dropped);
    const meaning = value && JSON.stringify([value.columnId, value.aggregate]);
    if (value === null || meaning === null || byMeaning.has(meaning)) {
      dropped.push(`${path}.${index}`);
    } else {
      byMeaning.set(meaning, value);
    }
  });
  return [...byMeaning.values()];
}

/** A value without its total when that is wrong; `null` when it names no column. */
function valueOf(entry: unknown, path: string, dropped: string[]): WjGridPivotValue | null {
  if (!isPlainObject(entry) || typeof entry['columnId'] !== 'string') {
    return null;
  }
  const { columnId, aggregate } = entry;
  if (isAggregateName(aggregate)) {
    return { columnId, aggregate };
  }
  if (aggregate !== undefined) {
    dropped.push(`${path}.aggregate`);
  }
  return { columnId };
}
