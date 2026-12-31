import type { WjGridCombinedFilter } from '../model/wj-grid-combined-filter';
import type { WjGridFilters } from '../model/wj-grid-filter';

/** What the user can leave rows out with. */
export interface AskedFilters {
  readonly filters: WjGridFilters;
  readonly combinedFilter: WjGridCombinedFilter | null;
  readonly quickFilter: string;
}

/** Whether a question to a server asks only for the rows that match something. */
export function isFiltered({ filters, combinedFilter, quickFilter }: AskedFilters): boolean {
  return Object.keys(filters).length > 0 || combinedFilter !== null || quickFilter !== '';
}
