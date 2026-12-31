import type { WjGridCalculatedColumn } from './wj-grid-calculated-column';
import type { WjGridPin } from './wj-grid-column-base';
import type { WjGridCombinedFilter } from './wj-grid-combined-filter';
import type { WjGridFilters } from './wj-grid-filter';
import type { WjGridPivot } from './wj-grid-pivot';
import type { WjGridSortKey } from './wj-grid-sort';

/**
 * What the user made of a grid's columns: one field per two-way model, with the model's name and
 * type. Plain data, safe to store as JSON and to give back to another grid with the same column
 * and group ids (#266).
 *
 * Every field is optional, so a state saved before a field existed still restores. Entries are
 * keyed by column or group ids: an entry for an id the grid no longer has is kept, and a renamed
 * id loses its entry. The grid stores one state: an app that wants other widths on a phone keeps
 * a state per layout and passes the one that fits.
 *
 * @example Save the view on each change and show it again after a reload.
 * ```html
 * <wj-grid
 *   [columns]="columns"
 *   [rows]="rows"
 *   [initialState]="saved"
 *   (stateChange)="save($event)"
 * />
 * ```
 * ```ts
 * protected readonly saved = JSON.parse(localStorage.getItem('people-view') ?? '{}');
 *
 * protected save(state: WjGridState): void {
 *   localStorage.setItem('people-view', JSON.stringify(state));
 * }
 * ```
 */
export interface WjGridState {
  /** The grid's `sort`. */
  readonly sort?: readonly WjGridSortKey[];
  /** The grid's `filters`. */
  readonly filters?: WjGridFilters;
  /**
   * The grid's `combinedFilter`; `null` is none. Restore it only where the user can see and remove
   * it: a page that has no control for it shows fewer rows and does not say why.
   */
  readonly combinedFilter?: WjGridCombinedFilter | null;
  /** The grid's `quickFilter`, as typed. */
  readonly quickFilter?: string;
  /** The grid's `widths`, in rem. */
  readonly widths?: Readonly<Record<string, number>>;
  /** The grid's `order`. */
  readonly order?: readonly string[];
  /** The grid's `visibility`. */
  readonly visibility?: Readonly<Record<string, boolean>>;
  /** The grid's `pinning`. */
  readonly pinning?: Readonly<Record<string, WjGridPin>>;
  /** The grid's `openColumnGroups`. */
  readonly openColumnGroups?: Readonly<Record<string, boolean>>;
  /** The grid's `groupBy`. */
  readonly groupBy?: readonly string[];
  /** The grid's `openRowGroups`. */
  readonly openRowGroups?: Readonly<Record<string, boolean>>;
  /**
   * The grid's `calculatedColumns`. `setState` without this field leaves them as they are, so a view
   * saved before the field existed does not delete what the user made; `[]` removes them.
   */
  readonly calculatedColumns?: readonly WjGridCalculatedColumn[];
  /** The grid's `pivot`; `null` is none. */
  readonly pivot?: WjGridPivot | null;
}
