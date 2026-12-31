import { DestroyRef, inject } from '@angular/core';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { WjGridRemoteOptions } from '../model/wj-grid-remote';
import { registerRemotePort } from '../services/remote-ports';
import { GroupContents } from './group-contents';
import { RemoteReader } from './remote-reader';
import { RemoteStore } from './remote-store';

/**
 * Rows that a server sorts, filters and pages (#283). You say how to read one page; the grid asks
 * for the one it shows:
 *
 * ```ts
 * readonly shifts = wjGridRemoteRows({
 *   params: () => ({ unitId: this.unitId() }),
 *   load: ({ pageIndex, pageSize, sort, params }) =>
 *     this.api.shifts({ ...params, page: pageIndex, size: pageSize, sort }),
 * });
 * ```
 * ```html
 * <wj-grid #grid [rows]="shifts.rows" [remote]="shifts" … />
 * <wj-grid-paginator [for]="grid" />
 * ```
 *
 * Without a paginator the grid adds the next page as the user nears the end of the rows.
 *
 * Call it in an injection context, as in a field of a component: with it goes what is under way.
 * One serves one grid.
 */
export function wjGridRemoteRows<T, P = undefined>(
  options: WjGridRemoteOptions<T, P>,
): WjGridRemoteRows<T> {
  const reader = new RemoteReader(options);
  const store = new RemoteStore<T, P>(options, {
    reader,
    contents: (owner, pageSize) => new GroupContents<T>(reader, pageSize, owner),
    canGroup: options.loadGroups !== undefined,
  });
  inject(DestroyRef).onDestroy(() => store.destroy());
  const remote: WjGridRemoteRows<T> = {
    rows: store.rows,
    total: store.total,
    status: store.status.asReadonly(),
    error: store.error,
    retry: () => store.retry(),
    reload: () => store.reload(),
    update: (change) => store.update(change),
  };
  registerRemotePort(remote, store);
  return remote;
}
