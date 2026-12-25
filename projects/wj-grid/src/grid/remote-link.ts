import { Signal, afterRenderEffect, computed, effect, signal, untracked } from '@angular/core';
import type { FocusCommands } from '../core/contracts/focus-commands';
import type { RemotePort, RemoteView } from '../core/contracts/remote-port';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import type { ActiveCell } from '../core/logic/grid-navigation';
import { rowOf } from '../core/logic/row-sections';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import { warnOfRemote } from './dev-warnings';
import type { GridPager } from './grid-pager';
import type { RowModel } from './row-model';

/** The rows asked for without a paginator, which the grid warns of. */
const DEFAULT_SIZE = 50;

/** What {@link RemoteLink} reads and calls. */
export interface RemoteLinkInputs {
  /** The `remote` input, and its port: `null` without one. */
  readonly remote: Signal<object | undefined>;
  readonly port: Signal<RemotePort | null>;
  readonly pager: Pick<GridPager, 'requested' | 'viewChanged' | 'scrollToStart'>;
  readonly rowModel: Pick<
    RowModel<unknown>,
    'sortKeys' | 'effectiveFilters' | 'quickText' | 'quickWords' | 'counts'
  >;
  /** The `rowFilter` input, which a server cannot run. */
  readonly rowFilter: Signal<unknown>;
  readonly focus: Pick<FocusCommands, 'activate'> & {
    readonly active: Signal<ActiveCell | null>;
    holds(): boolean;
    focusActiveCell(): void;
  };
  readonly announcer: Pick<GridAnnouncer, 'announce'>;
  readonly texts: Signal<WjGridTexts>;
}

/**
 * Between the grid and the server its rows come from (#283): asks for the view the grid shows,
 * and does what waits for the answer. Without a `remote` it does nothing.
 */
export class RemoteLink {
  /** An answer is on its way. */
  readonly isWaiting = computed(() => this.inputs.port()?.status() === 'loading');

  /** The grid waits, and nothing was shown before. */
  readonly isFirstLoad = computed(() => this.isWaiting() && this.hasNoAnswer());

  /** What failed: the view asked for, which has no rows then, or a reload of the one shown. */
  readonly failure = computed<'view' | 'reload' | null>(() => {
    if (this.inputs.port()?.status() !== 'error') {
      return null;
    }
    return this.hasNoAnswer() ? 'view' : 'reload';
  });

  private readonly hasNoAnswer = computed(() => this.inputs.port()?.answered() === null);

  /** What the grid shows, as a server is asked for it. */
  private readonly view = computed<RemoteView | null>(() => {
    const port = this.inputs.port();
    if (!port) {
      return null;
    }
    const { rowModel, pager } = this.inputs;
    const { page, size } = pager.requested() ?? { page: 0, size: DEFAULT_SIZE };
    const hasWords = rowModel.quickWords().length > 0;
    const view: RemoteView = {
      page,
      size,
      sort: rowModel.sortKeys(),
      filters: Object.fromEntries(rowModel.effectiveFilters()),
      quickFilter: hasWords ? rowModel.quickText().trim() : '',
      params: port.params(),
    };
    return { ...view, page: Math.min(page, lastPageOf(view, port)) };
  });

  /** The port that serves this grid. */
  private readonly connected = signal<RemotePort | null>(null);
  /** What waits for the answer. */
  private readonly held = signal<(() => void) | null>(null);
  /** The column whose header has focus since the user tried again: it goes to the rows. */
  private retriedFrom: string | null = null;
  private isFailureSaid = false;

  constructor(private readonly inputs: RemoteLinkInputs) {}

  /** Runs `act` once the rows of the view are there; never when they fail or another act comes. */
  whenAnswered(act: () => void): void {
    if (untracked(this.inputs.port) === null) {
      act();
    } else {
      this.held.set(act);
    }
  }

  /** Asks again after a failure. The button goes, so focus moves to the grid first. */
  retry(): void {
    const { focus, port } = this.inputs;
    const isWithoutRows = this.failure() === 'view';
    focus.focusActiveCell();
    this.retriedFrom = isWithoutRows ? headerColumnOf(focus.active()) : null;
    port()?.retry();
  }

  /** Registers the effects; called once, in the constructor of the grid. */
  start(): void {
    this.connect();
    this.showFirstPageOfNewParams();
    this.showStartOfNewView();
    // After the render: a paginator is bound by then, and the changes of one step are together.
    afterRenderEffect(() => {
      const port = this.connected();
      const view = this.view();
      if (port && view) {
        // Asked for something else: focus is where the user wants it.
        this.retriedFrom = null;
        untracked(() => port.show(view));
      }
    });
    afterRenderEffect(() => this.settle());
    this.warn();
  }

  private connect(): void {
    effect((onCleanup) => {
      const port = this.inputs.port();
      const disconnect = untracked(() => port?.connect()) ?? null;
      if (disconnect) {
        this.connected.set(port);
        onCleanup(disconnect);
        return;
      }
      this.connected.set(null);
      if (port) {
        warnOfRemote('shared');
      } else if (this.inputs.remote()) {
        warnOfRemote('notRemote');
      }
    });
  }

  /** The first value is no change: a page that was saved is shown. */
  private showFirstPageOfNewParams(): void {
    let last: { port: RemotePort | null; params: unknown } | null = null;
    effect(() => {
      const port = this.inputs.port();
      const params = port?.params();
      const isChange = last !== null && last.port === port && last.params !== params;
      last = { port, params };
      if (isChange) {
        untracked(() => this.inputs.pager.viewChanged());
      }
    });
  }

  private showStartOfNewView(): void {
    effect(() => {
      const answered = this.inputs.port()?.answered();
      if (answered) {
        untracked(() => {
          this.inputs.pager.scrollToStart();
          this.moveFocusToRows();
        });
      }
    });
  }

  private moveFocusToRows(): void {
    const { focus, rowModel } = this.inputs;
    const counts = rowModel.counts();
    const active = focus.active();
    const isWhereItWas = this.retriedFrom !== null && headerColumnOf(active) === this.retriedFrom;
    this.retriedFrom = null;
    if (isWhereItWas && active?.kind === 'cell' && focus.holds() && counts.data > 0) {
      focus.activate(
        { row: rowOf('data', 0, counts), column: active.column },
        { reveal: 'nearest' },
      );
    }
  }

  private settle(): void {
    const status = this.inputs.port()?.status();
    const act = this.held();
    if (status === 'loading') {
      this.isFailureSaid = false;
      return;
    }
    this.held.set(null);
    if (status === 'error') {
      untracked(() => this.onFailure());
    } else {
      untracked(() => act?.());
    }
  }

  /** Said once for each failure, not again when something else would have waited. */
  private onFailure(): void {
    this.retriedFrom = null;
    if (!this.isFailureSaid) {
      this.isFailureSaid = true;
      this.inputs.announcer.announce(this.inputs.texts().rowsFailed);
    }
  }

  private warn(): void {
    const warned = new Set<string>();
    const warnOnce = (problem: Parameters<typeof warnOfRemote>[0]): void => {
      if (!warned.has(problem)) {
        warned.add(problem);
        warnOfRemote(problem);
      }
    };
    afterRenderEffect(() => {
      const port = this.connected();
      if (!port) {
        return;
      }
      if (this.inputs.rowFilter()) {
        warnOnce('rowFilter');
      }
      const count = port.count();
      if (this.inputs.pager.requested() === null) {
        warnOnce('noPaginator');
      } else if (count !== null && count.total === undefined) {
        warnOnce('noTotal');
      }
    });
  }
}

/** The last page there is, `Infinity` until an answer to the same question said it. */
function lastPageOf(view: RemoteView, port: RemotePort): number {
  const count = port.count();
  if (count?.total === undefined || !isSameQuestion(count.view, view)) {
    return Infinity;
  }
  return Math.max(Math.ceil(count.total / view.size) - 1, 0);
}

function isSameQuestion(a: RemoteView, b: RemoteView): boolean {
  const question = (view: RemoteView): string => JSON.stringify({ ...view, page: 0, size: 0 });
  return question(a) === question(b);
}

function headerColumnOf(active: ActiveCell | null): string | null {
  const isHeader = active?.kind === 'cell' && active.place.section === 'header';
  return isHeader ? active.columnId : null;
}
