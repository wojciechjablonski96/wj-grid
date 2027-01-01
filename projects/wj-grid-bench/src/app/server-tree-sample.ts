import { Injector, WritableSignal, runInInjectionContext } from '@angular/core';
import { type WjGridRemoteRows, wjGridRemoteTree } from '@wojciechjablonski/grid-angular';

import { GridMeasure, MeasureRow, afterPaint, collectGarbage } from './grid-measure';
import { BLOCK, FIRST_FOLDER, TreeServer } from './tree-server';

/** What the tree of a server is made of on the bench page. */
export interface ServerTreeTarget {
  readonly rows: WritableSignal<readonly MeasureRow[]>;
  /** The server whose rows are shown instead of `rows`; `undefined` without one. */
  readonly remote: WritableSignal<WjGridRemoteRows<MeasureRow> | undefined>;
  readonly parentId: WritableSignal<((row: MeasureRow) => number | null) | undefined>;
  readonly openRows: WritableSignal<Readonly<Record<string, boolean>>>;
  readonly grid: () => HTMLElement;
}

/**
 * One sample of a tree of a server (#885), with 10,000 rows here under 200 open folders: ms from the
 * arrival of the block of one more folder, the first, to the settled end point.
 */
export async function sampleServerTree(
  target: ServerTreeTarget,
  measure: GridMeasure,
  injector: Injector,
): Promise<number> {
  const settle = (write: () => void): Promise<number> => measure.timeToRender(write, injector);
  const server = new TreeServer(target.rows());
  // Of this sample alone: what the tree holds goes with it.
  const ownInjector = Injector.create({ providers: [], parent: injector });
  const remote = runInInjectionContext(ownInjector, () =>
    wjGridRemoteTree<MeasureRow>({
      pageSize: BLOCK,
      load: (request) => server.load(request),
      childCount: TreeServer.childCount,
    }),
  );
  try {
    await settle(() => {
      target.parentId.set(TreeServer.folderOf);
      target.remote.set(remote);
    });
    await settle(() => server.sendTop());
    const open = server.openFolders();
    await settle(() => {
      // Given by the app, as the user would have to scroll to every folder.
      remote.update((rows) => [...rows, ...server.filledFolders()]);
      target.openRows.set(open);
    });
    await settle(() => target.openRows.set({ ...open, [FIRST_FOLDER]: true }));
    const before = remote.rows().length;
    collectGarbage();
    await afterPaint();
    const time = await settle(() => server.sendBlock());
    const hasBlock = remote.rows().length === before + BLOCK;
    if (!hasBlock || measure.dataCellCount(target.grid()) === 0) {
      throw new Error('wjGridBench: no work measured');
    }
    return time;
  } finally {
    await settle(() => {
      target.remote.set(undefined);
      target.parentId.set(undefined);
      target.openRows.set({});
    });
    ownInjector.destroy();
  }
}
