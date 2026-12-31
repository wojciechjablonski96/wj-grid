import type { WjGridColumnFilter } from '../model/wj-grid-filter';

/** Whether two filters ask the same, however they are written. */
export function isSameFilter(a: WjGridColumnFilter | null, b: WjGridColumnFilter | null): boolean {
  return JSON.stringify(asked(a)) === JSON.stringify(asked(b));
}

function asked(filter: WjGridColumnFilter | null): unknown {
  if (!filter?.conditions) {
    return filter?.values ?? null;
  }
  const conditions = filter.conditions.map((condition) => [
    condition.operator,
    'value' in condition ? condition.value : null,
    'to' in condition ? condition.to : null,
  ]);
  // One condition has nothing to be joined with.
  const join = conditions.length > 1 ? (filter.join ?? 'and') : null;
  return { conditions, join, andValues: filter.andValues };
}
