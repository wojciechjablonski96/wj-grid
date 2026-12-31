import { type Signal, computed } from '@angular/core';
import type { PivotPort } from '../../core/contracts/pivot-port';
import { GroupRow, groupRows } from '../../core/logic/group-rows';
import { PivotCells } from './pivot-cells';
import { type PivotContent, type PivotPath, countPaths } from './pivot-layout';
import type { PivotPlan } from './pivot-plan';
import type { PivotSource } from './pivot-source';

/** The pivot that the grid makes of its rows (#888). */
export class PivotOfRows implements PivotSource {
  readonly content = computed<PivotContent>(() => {
    const { columnFields, values } = this.plan();
    return { columnIds: columnFields.map(({ id }) => id), values };
  });

  readonly rowFields: PivotPort['rowFields'];

  /** The groups of the rows by the column fields: each becomes a header. */
  readonly roots = computed<readonly PivotPath[]>(() => {
    const levels = this.plan().columnFields.map((column) => this.port.levelOf(column));
    return levels.length === 0 ? [] : groupRows(this.port.rows(), levels, (path) => ({ path }));
  });

  readonly pathCount = computed(() => countPaths(this.roots()));

  readonly total = computed(
    () => new GroupRow<unknown>({ path: '' }, '', null, null, this.port.rows()),
  );

  private readonly cells = new PivotCells(this.roots);

  constructor(
    private readonly port: PivotPort,
    private readonly plan: Signal<PivotPlan>,
  ) {
    this.rowFields = port.rowFields;
  }

  groupAt(group: GroupRow<unknown>, path: PivotPath | null): GroupRow<unknown> | null {
    return this.cells.groupAt(group, path);
  }
}
