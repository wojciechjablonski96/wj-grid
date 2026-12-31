import { DestroyRef, inject } from '@angular/core';
import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import { registerRemotePort } from '../services/remote-ports';
import type { RemoteStore } from './remote-store';

/** What the app has of a store, which goes with the injector of the app's class. */
export function remoteRowsOf<T, P>(store: RemoteStore<T, P>): WjGridRemoteRows<T> {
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
