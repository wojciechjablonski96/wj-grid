import { type Signal, computed, linkedSignal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../../core/angular/wj-grid-column-group';
import { PIVOT_ROWS_ID, type Pivot, type PivotPort } from '../../core/contracts/pivot-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import type { GroupKey, GroupRow } from '../../core/logic/group-rows';
import { isSameData } from '../../core/logic/same-data';
import { TotalRow } from '../../core/logic/total-row';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';
import { pivotLayout } from './pivot-layout';
import { partsOf } from './pivot-parts';
import { PivotOfRows } from './pivot-of-rows';
import { PivotOfServer } from './pivot-of-server';
import { pivotPlan } from './pivot-plan';
import { effectiveSort, pivotQuestion } from './pivot-question';
import type { PivotSource } from './pivot-source';

/**
 * In rem: a pinned column without a width gets the least one, which cuts the labels. No wider, as a
 * grid as narrow as a phone unpins what takes more than half of it.
 */
const LABEL_WIDTH = 8;

/** The one row of all the rows, for the life of the grid: heights follow the key (D12). */
const TOTAL_KEY: GroupKey = { path: 'pivot:total' };

/** The columns of a pivot, and the rows of each cell (#888, D5 to D13). */
export class PivotColumns implements Pivot {
  /** What the models ask for. */
  private readonly plan = computed(() => pivotPlan(this.port, this.texts()));

  private readonly ofRows: PivotSource;
  private readonly ofServer: PivotSource;
  private readonly source = computed(() => (this.port.isRemote() ? this.ofServer : this.ofRows));

  /** How many columns there would be, when they are more than those allowed; else 0 (D10). */
  readonly excess = computed(() => {
    const pathCount = this.source().pathCount();
    const count = (pathCount + 1) * this.source().content().values.length;
    // Without paths there are only the totals, which are always there.
    return pathCount > 0 && count > this.maxColumns() ? count : 0;
  });

  private readonly layout = computed(() => {
    const source = this.source();
    const roots = this.excess() > 0 ? [] : source.roots();
    // A server may have left out the paths for a lower limit than that of now.
    const isTooWide = roots.length === 0 && source.pathCount() > 0;
    const content = isTooWide ? { ...source.content(), columnIds: [] } : source.content();
    return pivotLayout(content, roots, {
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

  readonly total = computed(
    () => new TotalRow(TOTAL_KEY, this.source().total(), this.texts().total),
  );

  readonly question = computed(() =>
    pivotQuestion(this.plan(), {
      maxColumns: this.maxColumns(),
      sort: this.sortOf(this.port.rowFields()),
    }),
  );

  readonly sortKey = computed(() => {
    const { content, rowFields } = this.source();
    return effectiveSort(content(), this.sortOf(rowFields()))?.key ?? null;
  });

  constructor(
    private readonly port: PivotPort,
    private readonly texts: Signal<WjGridPivotTexts>,
    private readonly maxColumns: Signal<number>,
  ) {
    this.ofRows = new PivotOfRows(port, this.plan);
    this.ofServer = new PivotOfServer(port, texts, this.plan);
  }

  cellGroup(group: GroupRow<unknown>, columnId: string): GroupRow<unknown> | null {
    const cell = this.layout().cells.get(columnId);
    return cell ? this.source().groupAt(group, cell.path, columnId) : null;
  }

  partsOf(columnId: string): ReadonlySet<string> {
    return partsOf(this.layout().cells, columnId);
  }

  /** Without row groups there is nothing to sort. */
  private sortOf(rowFields: readonly unknown[]): readonly WjGridSortKey[] {
    return rowFields.length > 0 ? this.port.sort() : [];
  }

  /** The column with the labels of the row groups. */
  private labelColumn(): WjGridColumn<unknown> {
    const fields = this.source().rowFields();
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
