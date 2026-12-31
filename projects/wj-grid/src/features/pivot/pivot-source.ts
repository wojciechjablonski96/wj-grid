import type { Signal } from '@angular/core';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { GroupRow } from '../../core/logic/group-rows';
import type { PivotContent, PivotPath } from './pivot-layout';

/** Where a pivot has its headers and totals from: the rows here, or a server (#889, D11). */
export interface PivotSource {
  readonly content: Signal<PivotContent>;
  /** The columns that the rows are grouped by, the outermost first. */
  readonly rowFields: Signal<readonly WjGridResolvedColumn<unknown>[]>;
  /** The outermost paths, with the others in them. */
  readonly roots: Signal<readonly PivotPath[]>;
  /** How many paths there are, of every length; a server may have sent none of them. */
  readonly pathCount: Signal<number>;
  /** All the rows. */
  readonly total: Signal<GroupRow<unknown>>;
  /** The group that the total of a cell is read from; `null` for a cell without rows. */
  groupAt(
    group: GroupRow<unknown>,
    path: PivotPath | null,
    columnId: string,
  ): GroupRow<unknown> | null;
}
