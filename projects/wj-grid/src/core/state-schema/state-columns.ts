import { effectiveCombinedFilter } from '../logic/combined-filter';
import { isControlColumn } from '../logic/control-columns';
import { conditionFit, effectiveFilter } from '../logic/filter-rows';
import type { WjGridColumnBase, WjGridColumnType } from '../model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { WjGridState } from '../model/wj-grid-state';

type Column = WjGridColumnBase<never>;
type Fold = (text: string) => string;

/** What a calculated column can hold and a filter can compare. */
const CALCULATED_TYPES: readonly WjGridColumnType[] = ['number', 'date', 'text'];

/** The columns that a state can name, to say in words what it asks of them (#894, D11). */
export class StateColumns {
  private readonly byId: ReadonlyMap<string, Column>;
  private readonly calculated: ReadonlySet<string>;

  constructor(
    columns: readonly Column[],
    state: WjGridState,
    private readonly fold: Fold,
  ) {
    // The grid filters by no control column, whatever the column says (#894, D2).
    const known = columns.map((column) =>
      isControlColumn(column) ? { ...column, filterable: false } : column,
    );
    const own = new Set(columns.map(({ id }) => id));
    const added = (state.calculatedColumns ?? []).filter(({ id }) => !own.has(id));
    const filterable = known.some((column) => column.filterable);
    this.calculated = new Set(added.map(({ id }) => id));
    this.byId = new Map(
      [...known, ...added.map(({ id, header }) => ({ id, header, filterable }))].map((column) => [
        column.id,
        column,
      ]),
    );
  }

  /** The ids in the order of the columns, then those of columns that have gone. */
  inOrder(ids: Iterable<string>): readonly string[] {
    const wanted = new Set(ids);
    return [...new Set([...this.byId.keys(), ...wanted])].filter((id) => wanted.has(id));
  }

  /** The header of a column, or the id of one that has gone. */
  headerOf(columnId: string): string {
    return this.byId.get(columnId)?.header ?? columnId;
  }

  /** The type that a filter compares by. */
  typeOf(columnId: string, filter: WjGridColumnFilter): WjGridColumnType {
    return this.calculated.has(columnId)
      ? this.comparedType(filter)
      : (this.byId.get(columnId)?.type ?? 'text');
  }

  /** The part of a filter that the grid applies, `null` for none. */
  effective(columnId: string, filter: WjGridColumnFilter): WjGridColumnFilter | null {
    return this.byId.get(columnId)?.filterable
      ? effectiveFilter(filter, this.typeOf(columnId, filter), this.fold)
      : null;
  }

  /**
   * Whether the filter across columns does something. What a calculated column holds is not known
   * here, so the filter counts when it would with any type.
   */
  hasCombinedFilter({ combinedFilter = null }: WjGridState): boolean {
    return CALCULATED_TYPES.some((type) => {
      const columns = [...this.byId.values()].map((column) =>
        this.calculated.has(column.id) ? { ...column, type } : column,
      );
      return effectiveCombinedFilter(combinedFilter, columns, this.fold) !== null;
    });
  }

  /**
   * Only the grid knows what an expression gives, so the operands of the filter tell. A text that
   * reads as a day is worded as one: this is about the words, not about what the grid compares.
   */
  private comparedType({ conditions = [] }: WjGridColumnFilter): WjGridColumnType {
    const compared = conditions.filter((condition) => 'value' in condition);
    const fits = (type: WjGridColumnType): boolean =>
      compared.some((condition) => conditionFit(condition, type, this.fold) === 'fits');
    return CALCULATED_TYPES.find(fits) ?? 'text';
  }
}
