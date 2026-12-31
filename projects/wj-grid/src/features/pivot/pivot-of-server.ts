import { type Signal, computed } from '@angular/core';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { PivotPort } from '../../core/contracts/pivot-port';
import type { PivotQuestionValue, SentPivot } from '../../core/contracts/remote-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import { GroupRow } from '../../core/logic/group-rows';
import type { PivotContent, PivotPath } from './pivot-layout';
import { type PivotPlan, type PivotValue, rowsOf, valueOf } from './pivot-plan';
import type { PivotSource } from './pivot-source';

/** Shown by nobody: there are no rows before the first answer. */
const NO_ROWS = new GroupRow<unknown>({ path: '' }, '', null, null, []);

/**
 * The pivot that a server sent, until it answers the next question (#889, D7). Before the first
 * answer it has what is asked for, without the paths, which nobody knows.
 */
export class PivotOfServer implements PivotSource {
  readonly content = computed<PivotContent>(() => {
    const sent = this.port.sent();
    return sent
      ? { columnIds: sent.question.columns, values: this.valuesOf(sent) }
      : { columnIds: [], values: this.plan().values };
  });

  readonly rowFields = computed(() => {
    const sent = this.port.sent();
    const columns = this.port.columns();
    return sent
      ? sent.groupBy.map((id) => columns.get(id)).filter((column) => column !== undefined)
      : this.port.rowFields();
  });

  readonly roots = computed(() => this.port.sent()?.roots ?? []);
  readonly pathCount = computed(() => this.port.sent()?.pathCount ?? 0);
  readonly total = computed(() => this.port.sent()?.total ?? NO_ROWS);

  constructor(
    private readonly port: PivotPort,
    private readonly texts: Signal<WjGridPivotTexts>,
    private readonly plan: Signal<PivotPlan>,
  ) {}

  /** A group has its cells in its totals, under the ids of the columns that show them (D11). */
  groupAt(
    group: GroupRow<unknown>,
    _: PivotPath | null,
    columnId: string,
  ): GroupRow<unknown> | null {
    return Object.hasOwn(group.totals ?? {}, columnId) ? group : null;
  }

  private valuesOf({ question }: SentPivot): readonly PivotValue[] {
    return question.values.map((value) => this.valueOf(value)).filter((value) => value !== null);
  }

  /** `null` for one whose column is gone, or has no total any more. */
  private valueOf({ columnId, chosen }: PivotQuestionValue): PivotValue | null {
    if (columnId === null) {
      return rowsOf(this.port, this.texts());
    }
    const column: WjGridResolvedColumn<unknown> | undefined = this.port.columns().get(columnId);
    return column?.source.aggregate
      ? valueOf({ columnId, aggregate: chosen ?? undefined }, column, this.texts())
      : null;
  }
}
