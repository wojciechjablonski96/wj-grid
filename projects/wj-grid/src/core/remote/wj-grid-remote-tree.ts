import type { WjGridRemoteRows } from '../angular/wj-grid-remote-rows';
import type { WjGridRemoteTreeOptions } from '../model/wj-grid-remote-tree';
import { remoteRowsOf } from './remote-rows';
import { RemoteStore } from './remote-store';
import { TreeContents } from './tree-contents';
import { TreeReader } from './tree-reader';

/**
 * The rows of a tree that a server sends parent by parent, as the user opens them (#885). You say
 * how to read one page of the rows under a parent, and which rows have some below them:
 *
 * ```ts
 * readonly files = wjGridRemoteTree<FileEntry>({
 *   load: ({ parentId, pageIndex, pageSize, sort }) =>
 *     this.api.files({ folder: parentId, page: pageIndex, size: pageSize, sort }),
 *   childCount: (file) => file.entryCount,
 * });
 * ```
 * ```html
 * <wj-grid [rows]="files.rows" [remote]="files" [rowId]="idOf" [parentId]="folderOf" … />
 * ```
 *
 * Call it in an injection context, as in a field of a component: with it goes what is under way.
 * One serves one grid.
 */
export function wjGridRemoteTree<T, P = undefined>(
  options: WjGridRemoteTreeOptions<T, P>,
): WjGridRemoteRows<T> {
  const reader = new TreeReader(options.load);
  const { childCount, matches = () => true } = options;
  return remoteRowsOf(
    new RemoteStore<T, P>(options, {
      reader,
      contents: (host) => new TreeContents<T>(reader, host, { childCount, matches }),
      canGroup: false,
    }),
  );
}
