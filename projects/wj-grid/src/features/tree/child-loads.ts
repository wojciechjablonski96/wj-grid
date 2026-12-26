import { type WritableSignal, untracked } from '@angular/core';
import type { ChildLoadsPort } from '../../core/contracts/child-loads-port';
import type { LoadPhase, RowLoad } from '../../core/logic/row-load';
import type { TreeRow } from '../../core/logic/row-tree';
import { withDescendants } from '../../core/logic/tree-selection';
import { loadOnce } from '../../core/remote/load-once';

/** A load is announced only when it takes longer than this, in ms. */
const LOADING_ANNOUNCE_DELAY = 500;

/** A load under way. */
interface ActiveLoad {
  /** Every row that was there, or was seen to come. */
  known: ReadonlySet<unknown>;
  readonly timer: ReturnType<typeof setTimeout>;
  cancel: () => void;
}

/**
 * Loads the rows under a row of a tree when the user opens it (#286, D6), into the app's own rows.
 * The only writer of what came of each load.
 */
export class ChildLoads<T> {
  private readonly active = new Map<unknown, ActiveLoad>();

  constructor(
    private readonly loads: WritableSignal<ReadonlyMap<unknown, RowLoad<T>>>,
    private readonly port: ChildLoadsPort<T>,
  ) {}

  /** Asks the app for the rows under one, unless it is asked already. */
  start({ key, row }: TreeRow<T>): void {
    const lazy = this.port.lazyChildren();
    if (!lazy || this.active.has(key)) {
      return;
    }
    const load: ActiveLoad = {
      known: this.allKeys(),
      timer: setTimeout(() => this.sayLoading(key), LOADING_ANNOUNCE_DELAY),
      cancel: () => undefined,
    };
    this.active.set(key, load);
    this.setPhase(key, row, 'loading');
    // The app's rows have arrived in the grid only once it renders.
    const done = (): void => this.port.afterRender(() => this.finish(key, load));
    load.cancel = loadOnce((abortSignal) => lazy.load(row, abortSignal), {
      next: done,
      end: done,
      error: (failure) => this.fail(key, load, failure),
    });
  }

  /** Follows the rows of the app: call it in an effect. */
  follow(): void {
    // A grid without a tree is not to make one for this.
    if (this.loads().size === 0) {
      return;
    }
    const { byKey } = this.port.rows.tree();
    untracked(() => {
      for (const [key, load] of [...this.active]) {
        if (byKey.has(key)) {
          this.noteNewRows(key, load);
        } else {
          load.cancel();
          this.forget(key, load);
        }
      }
      const kept = [...this.loads()].filter(([key]) => byKey.has(key));
      if (kept.length < this.loads().size) {
        this.loads.set(new Map(kept));
      }
    });
  }

  /** The grid goes: gives up every load. */
  stop(): void {
    for (const [key, load] of [...this.active]) {
      load.cancel();
      this.forget(key, load);
    }
  }

  private finish(key: unknown, load: ActiveLoad): void {
    const node = this.port.rows.nodeWith(key);
    if (this.active.get(key) !== load || node === null) {
      return;
    }
    this.noteNewRows(key, load);
    this.forget(key, load);
    const isEmpty = node.children.length === 0;
    this.setPhase(key, node.row, isEmpty ? 'empty' : 'loaded');
    if (isEmpty) {
      this.port.close(key);
    }
    this.sayLoaded(node);
  }

  private fail(key: unknown, load: ActiveLoad, failure: unknown): void {
    this.forget(key, load);
    this.port.errorHandler.handleError(failure);
    const node = this.port.rows.nodeWith(key);
    if (node === null) {
      return;
    }
    this.setPhase(key, node.row, 'failed');
    this.port.close(key);
    // The app may have added rows just before.
    this.port.afterRender(() => this.noteNewRows(key, load));
    this.port.announcer.announce(this.port.intl.texts().rowTreeFailed(this.port.nameOf(node.row)));
  }

  private forget(key: unknown, load: ActiveLoad): void {
    clearTimeout(load.timer);
    this.active.delete(key);
  }

  /** New rows that came under one while it loads are selected with it; not those moved there. */
  private noteNewRows(key: unknown, load: ActiveLoad): void {
    const node = this.port.rows.nodeWith(key);
    const added = withDescendants(node?.children ?? [])
      .map((under) => under.key)
      .filter((under) => !load.known.has(under));
    load.known = this.allKeys();
    if (added.length > 0) {
      this.port.selectUnder(key, added);
    }
  }

  private allKeys(): ReadonlySet<unknown> {
    return new Set(this.port.rows.tree().byKey.keys());
  }

  private setPhase(key: unknown, row: T, phase: LoadPhase): void {
    this.loads.update((loads) => new Map(loads).set(key, { phase, row }));
  }

  private sayLoading(key: unknown): void {
    const node = this.port.rows.nodeWith(key);
    if (node !== null) {
      const name = this.port.nameOf(node.row);
      this.port.announcer.announce(this.port.intl.texts().rowTreeLoading(name));
    }
  }

  /** How many rows came; nothing of a row the user closed meanwhile, as they were told so. */
  private sayLoaded(node: TreeRow<T>): void {
    const texts = this.port.intl.texts();
    const name = this.port.nameOf(node.row);
    const count = node.children.length;
    const shown = this.port.rows.childrenOf(node).length;
    if (count === 0) {
      this.port.announcer.announce(texts.rowTreeEmpty(name));
    } else if (shown === 0) {
      this.port.announcer.announce(texts.rowTreeNoneMatch(name, count));
    } else if (this.port.rows.isOpen(node.key)) {
      this.port.announcer.announce(texts.rowTreeOpened(name, shown));
    }
  }
}
