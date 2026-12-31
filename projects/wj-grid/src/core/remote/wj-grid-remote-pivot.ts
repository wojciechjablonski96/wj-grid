import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { WjGridRemotePivotOptions } from '../model/wj-grid-remote-pivot';
import { GroupContents } from './group-contents';
import { PivotAnswers } from './pivot-answers';
import { PivotReader } from './pivot-reader';
import { remoteRowsOf } from './remote-rows';
import { RemoteStore } from './remote-store';

/**
 * Rows of a server that calculates their pivot too (#889). It is `wjGridRemoteRows` with one
 * function more, which reads groups with their cells:
 *
 * ```ts
 * readonly shifts = wjGridRemotePivot({
 *   load: (request) => this.api.shifts(request),
 *   loadGroups: (request) => this.api.shiftGroups(request),
 *   loadPivot: (request) => this.api.shiftPivot(request),
 * });
 * ```
 * ```html
 * <wj-grid #grid [rows]="shifts.rows" [remote]="shifts" [(groupBy)]="groupBy" [(pivot)]="pivot" … />
 * <wj-grid-pivot-panel [for]="grid" />
 * ```
 *
 * With `columnId: null` it is asked for all the rows as one group: the cells of the answer are the
 * columns that the grid makes.
 *
 * Call it in an injection context, as in a field of a component. One serves one grid.
 */
export function wjGridRemotePivot<T, P = undefined>(
  options: WjGridRemotePivotOptions<T, P>,
): WjGridRemoteRows<T> {
  const pivot = new PivotAnswers();
  const reader = new PivotReader<T, P>(options, pivot);
  return remoteRowsOf(
    new RemoteStore<T, P>(options, {
      reader,
      contents: ({ owner, pageSize }) => new GroupContents<T>(reader, pageSize, owner),
      canGroup: true,
      isTree: false,
      pivot,
    }),
  );
}
