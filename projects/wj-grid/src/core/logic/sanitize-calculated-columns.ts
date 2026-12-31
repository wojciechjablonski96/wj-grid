import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import type { WjGridCalculatedColumn } from '../model/wj-grid-calculated-column';
import { MOST_EXPRESSIONS } from './expression-set';
import { isPlainObject } from './plain-object';

const AGGREGATES: ReadonlySet<unknown> = new Set<WjGridAggregateName>([
  'sum',
  'count',
  'min',
  'max',
  'average',
]);

/**
 * The calculated columns in `raw`, which may come from storage the app does not control; `null`
 * when it is no list. `dropped` gets the path of each entry, or total, that is left out (#886, D1).
 * Those past the limit are left out too: each would be a column, and a long list stops the page (D16).
 */
export function sanitizeCalculatedColumns(
  raw: unknown,
  path = '',
  dropped: string[] = [],
): readonly WjGridCalculatedColumn[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const byId = new Map<string, WjGridCalculatedColumn>();
  for (const [index, entry] of raw.entries()) {
    if (byId.size === MOST_EXPRESSIONS) {
      dropped.push(`${path}.${index} and the next ones`);
      break;
    }
    const column = columnOf(entry);
    if (!column || byId.has(column.id)) {
      dropped.push(`${path}.${index}`);
      continue;
    }
    const { aggregate, ...texts } = column;
    const isRight = AGGREGATES.has(aggregate);
    if (aggregate !== undefined && !isRight) {
      dropped.push(`${path}.${index}.aggregate`);
    }
    byId.set(column.id, isRight ? column : texts);
  }
  return [...byId.values()];
}

/** The entry with its three texts, and a total still to check. */
function columnOf(entry: unknown): WjGridCalculatedColumn | null {
  if (!isPlainObject(entry)) {
    return null;
  }
  const { id, header, expression, aggregate } = entry;
  const isRight = [id, header, expression].every((text) => typeof text === 'string') && id !== '';
  return isRight ? ({ id, header, expression, aggregate } as WjGridCalculatedColumn) : null;
}
