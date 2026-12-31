import { untracked } from '@angular/core';
import type { ContentKey } from '../contracts/remote-port';
import type { WjGridRemoteTreeOptions } from '../model/wj-grid-remote-tree';
import { loadOnce } from './load-once';
import { hasList, knownCount } from './remote-answer';
import {
  type BlockHandler,
  type BlockReader,
  type BlockRequest,
  pageRequest,
} from './remote-reader';

/** Asks the app's `load` for the rows directly under a parent (#885, D1). */
export class TreeReader<T, P> implements BlockReader<T, ContentKey> {
  constructor(private readonly load: WjGridRemoteTreeOptions<T, P>['load']) {}

  read(wanted: BlockRequest, handler: BlockHandler<T>): () => void {
    const parentId = wanted.content;
    const request = { ...pageRequest<P>(wanted), parentId };
    return untracked(() =>
      loadOnce((abortSignal) => this.load(request, abortSignal), {
        next: (answer) => {
          if (!hasList(answer, 'rows')) {
            throw new TypeError('`load` did not answer with `rows`');
          }
          handler.next({
            entries: answer.rows,
            total: knownCount(answer.total, 'load', 'total'),
            rowCount:
              parentId === null ? knownCount(answer.rowCount, 'load', 'rowCount') : undefined,
          });
        },
        error: (reason) => handler.error(reason),
      }),
    );
  }
}
