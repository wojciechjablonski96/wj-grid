import { type Signal, computed, linkedSignal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../../core/angular/wj-grid-column-group';
import { PIVOT_ROWS_ID, type Pivot, type PivotPort } from '../../core/contracts/pivot-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { type GroupKey, GroupRow, groupRows } from '../../core/logic/group-rows';
import { isSameData } from '../../core/logic/same-data';
import { TotalRow } from '../../core/logic/total-row';
import { PivotCells } from './pivot-cells';
import { type PivotPath, countColumns, pivotLayout } from './pivot-layout';
import { pivotPlan } from './pivot-plan';

/**
 * In rem: a pinned column without a width gets the least one, which cuts the labels. No wider, as a
 * grid as narrow as a phone unpins what takes more than half of it.
 */
const LABEL_WIDTH = 8;

/** The one row of all the rows, for the life of the grid: heights follow the key (D12). */
const TOTAL_KEY: GroupKey = { path: 'pivot:total' };

/** The columns of a pivot, and the rows of each cell (#888, D5 to D13). */
export class PivotColumns implements Pivot {
  private readonly plan = computed(() => pivotPlan(this.port, this.texts()));

  /** The groups of the rows by the column fields: each becomes a header. */
  private readonly roots = computed<readonly PivotPath[]>(() => {
    const levels = this.plan().columnFields.map((column) => this.port.levelOf(column));
    return levels.length === 0 ? [] : groupRows(this.port.rows(), levels, (path) => ({ path }));
  });

  /** How many columns there would be, when they are more than those allowed; else 0 (D10). */
  readonly excess = computed(() => {
    const roots = this.roots();
    const count = countColumns(roots, this.plan().values.length);
    // Without fields there are only the totals, which are always there.
    return roots.length > 0 && count > this.maxColumns() ? count : 0;
  });

  private readonly layout = computed(() => {
    const isTooWide = this.excess() > 0;
    const plan = isTooWide ? { ...this.plan(), columnFields: [] } : this.plan();
    return pivotLayout(plan, isTooWide ? [] : this.roots(), {
      labelOf: (path) => this.port.labelOf(path),
      total: this.texts().total,
    });
  });

  readonly columns: Signal<readonly WjGridColumn<unknown>[]> = kept(() => [
    this.labelColumn(),
    ...this.layout().columns,
  ]);
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]> = kept(
    () => this.layout().columnGroups,
  );

  readonly cellColumns = computed(
    () => new Map([...this.layout().cells].map(([id, { column }]) => [id, column])),
  );

  readonly total = computed(() => {
    const rows = new GroupRow<unknown>(TOTAL_KEY, '', null, null, this.port.rows());
    return new TotalRow(TOTAL_KEY, rows, this.texts().total);
  });

  private readonly cells = new PivotCells(this.roots);

  constructor(
    private readonly port: PivotPort,
    private readonly texts: Signal<WjGridPivotTexts>,
    private readonly maxColumns: Signal<number>,
  ) {}

  cellGroup(group: GroupRow<unknown>, columnId: string): GroupRow<unknown> | null {
    const cell = this.layout().cells.get(columnId);
    return cell ? this.cells.groupAt(group, cell.path) : null;
  }

  /** The column with the labels of the row groups. */
  private labelColumn(): WjGridColumn<unknown> {
    const fields = this.port.rowFields();
    const isGrouped = fields.length > 0;
    return {
      id: PIVOT_ROWS_ID,
      header: isGrouped ? fields.map(({ header }) => header).join(', ') : this.texts().total,
      rowHeader: true,
      pinned: 'start',
      width: Math.max(
        LABEL_WIDTH,
        ...fields.flatMap(({ source: { width = 0, minWidth = 0 } }) => [width, minWidth]),
      ),
      sortable: isGrouped,
      resizable: true,
    };
  }
}

/** A list with the objects of before where they say the same, so they are not drawn again (D20). */
function kept<Item extends { readonly id: string }>(
  list: () => readonly Item[],
): Signal<readonly Item[]> {
  return linkedSignal<readonly Item[], readonly Item[]>({
    source: list,
    computation: (items, previous) => {
      const before = new Map(previous?.value.map((item) => [item.id, item]));
      return items.map((item) => {
        const old = before.get(item.id);
        return old && isSameData(old, item) ? old : item;
      });
    },
    equal: (a, b) => a.length === b.length && a.every((item, index) => item === b[index]),
  });
}
