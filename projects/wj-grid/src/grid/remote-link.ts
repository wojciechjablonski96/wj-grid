import {
  Signal,
  afterRenderEffect,
  computed,
  effect,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import type { FocusCommands } from '../core/contracts/focus-commands';
import type {
  PivotQuestion,
  RemoteFailure,
  RemoteOwner,
  RemotePort,
  RemoteView,
} from '../core/contracts/remote-port';
import type { WjGridTexts } from '../core/i18n/wj-grid-texts';
import { type ActiveCell, rowOfFocus } from '../core/logic/grid-navigation';
import { rowOf } from '../core/logic/row-sections';
import { isSameData } from '../core/logic/same-data';
import type { GridAnnouncer } from '../core/services/grid-announcer';
import { type RemoteProblem, warnOfRemote } from './dev-warnings';
import type { GridPager } from './grid-pager';
import type { RowModel } from './row-model';

/** What {@link RemoteLink} reads and calls. */
export interface RemoteLinkInputs<T> {
  /** The `remote` input, and its port: `null` without one. */
  readonly remote: Signal<object | undefined>;
  readonly port: Signal<RemotePort | null>;
  readonly pager: Pick<GridPager, 'requested' | 'showFirst'>;
  readonly rowModel: Pick<
    RowModel<T>,
    | 'askedSortKeys'
    | 'effectiveFilters'
    | 'effectiveCombinedFilter'
    | 'quickText'
    | 'quickWords'
    | 'counts'
    | 'shownCount'
    | 'hasGap'
    | 'hasServerGroups'
    | 'hasTopEntries'
    | 'rowGroups'
    | 'topCount'
    | 'topIndexAt'
  >;
  /** What a server is asked for a pivot; `null` for its rows (#889, D5). */
  readonly pivot: Signal<PivotQuestion | null>;
  /** The answer is of a pivot, and nothing is there to show it (#889, D7). */
  readonly isPivotLost: Signal<boolean>;
  /** What the port asks of the grid, and tells it. */
  readonly owner: RemoteOwner;
  /** A content is on its way because it is in view: more top entries wait for it (#785). */
  readonly isReadingContent: Signal<boolean>;
  /** Whether the user last pressed a key in the grid, not a pointer. */
  readonly isLastInputKey: () => boolean;
  /** Scrolls to the first data row, and reads the scroll position again. */
  readonly scrollToStart: () => void;
  /** The grid has no height of its own: it is as tall as its rows, and never scrolls. */
  readonly isAsTallAsRows: () => boolean;
  readonly growWithRows: Signal<boolean>;
  /** Less than one height of the grid is left below what is in view. */
  readonly isNearEnd: Signal<boolean>;
  /** The `groupBy` model, which needs every row (#285), or a server that groups (#785). */
  readonly groupBy: Signal<readonly string[]>;
  /** The `parentId` input, which would need every row too (#286). */
  readonly parentId: Signal<unknown>;
  /** The `lazyChildren` input, which is for rows that the app loads. */
  readonly lazyChildren: Signal<unknown>;
  /** Whether the rows can be shown as a tree: there are `rowId` and `parentId`. */
  readonly isTree: Signal<boolean>;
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
export class RemoteLink<T> {
  /** An answer is on its way that will take the place of the rows. */
  readonly isWaiting = computed(() => this.isLoading() && !this.inputs.port()?.isAdding());

  /** The next rows of a list are on their way. */
  readonly isAddingRows = computed(() => this.isLoading() && !!this.inputs.port()?.isAdding());

  /** The grid waits, and nothing was shown before. */
  readonly isFirstLoad = computed(() => this.isWaiting() && this.hasNoAnswer());

  /**
   * What failed: the view asked for, which has no rows then, a reload of the one shown, or more
   * rows of a list.
   */
  readonly failure = computed<'view' | 'reload' | 'more' | null>(() => {
    const port = this.inputs.port();
    if (port?.status() !== 'error') {
      return null;
    }
    if (this.hasNoAnswer()) {
      return 'view';
    }
    return port.isAdding() ? 'more' : 'reload';
  });

  /** What the strip below the rows says; `null` when it has a button only, or is not there. */
  readonly stripText = computed(() => {
    const texts = this.inputs.texts();
    if (this.isAddingRows()) {
      return this.inputs.rowModel.hasServerGroups()
        ? texts.moreGroupsLoading
        : texts.moreRowsLoading;
    }
    return this.failure() === 'view' ? null : this.failureText();
  });

  /**
   * How many rows of a list are on the server only, as far as is known; none with groups or a tree,
   * whose rows are counted by {@link isOpenEnded}.
   */
  readonly rowsNotHere = computed(() => {
    const { port, rowModel } = this.inputs;
    if (rowModel.hasTopEntries() || !port()?.hasMore() || !this.isList()) {
      return 0;
    }
    return Math.max((port()?.count()?.total ?? 0) - rowModel.counts().data, 0);
  });

  /** More rows are to come below or among those shown, and nobody knows how many. */
  readonly isOpenEnded = computed(() => {
    const { port, rowModel } = this.inputs;
    const goesOn = this.isList() && !!port()?.hasMore();
    // How many rows the groups that come will show is not known, whatever their number (#785, D11),
    // nor how many those of a tree will (#885, D12).
    return rowModel.hasTopEntries()
      ? goesOn || rowModel.hasGap()
      : goesOn && port()?.count()?.total === undefined;
  });

  /** The server did not say how many rows there are, and a list did not end (#292). */
  readonly isCountUnknown = computed(() => {
    const { port: remote, rowModel } = this.inputs;
    const port = remote();
    const isWithoutCount = port !== null && port.count()?.rowCount === undefined;
    const canBeOther = !!port?.hasMore() || !this.isList() || rowModel.hasTopEntries();
    return isWithoutCount && canBeOther;
  });

  /** How many rows, or outermost groups or rows, a list with a paginator has; else `null`. */
  readonly listedRows = computed(() => {
    const { port, pager } = this.inputs;
    return port() !== null && pager.requested()?.isList ? this.loaded() : null;
  });

  /** How many of what the pages are made of are here: the outermost groups or rows, or all. */
  private readonly loaded = computed(() => {
    const { rowModel } = this.inputs;
    return rowModel.topCount() ?? rowModel.counts().data;
  });

  /** What was asked for is not there: it is on its way, or it failed. */
  readonly isUnanswered = computed(() => {
    const port = this.inputs.port();
    return port !== null && port.status() !== 'ready';
  });

  private readonly isLoading = computed(() => this.inputs.port()?.status() === 'loading');
  private readonly isList = computed(() => !!this.inputs.port()?.answered()?.isList);

  private readonly hasNoAnswer = computed(() => this.inputs.port()?.answered() === null);

  /** What a server is asked, whatever the page. */
  private readonly question = computed(
    () => {
      const { rowModel, port } = this.inputs;
      const hasWords = rowModel.quickWords().length > 0;
      const pivot = this.inputs.pivot();
      return {
        // A pivot has a sort and totals of its own.
        sort: pivot ? [] : rowModel.askedSortKeys(),
        filters: Object.fromEntries(rowModel.effectiveFilters()),
        combinedFilter: rowModel.effectiveCombinedFilter(),
        quickFilter: hasWords ? rowModel.quickText().trim() : '',
        params: port()?.params(),
        groupBy: rowModel.rowGroups.columns().map(({ id }) => id),
        aggregates: pivot ? {} : rowModel.rowGroups.aggregates(),
        pivot,
      };
    },
    { equal: isSameData },
  );

  /** The last page of a list without a paginator, which grows until the question or the source changes. */
  private readonly listPage = linkedSignal({
    source: () => ({ question: this.question(), port: this.inputs.port() }),
    computation: () => 0,
  });

  /** What the grid shows, as a server is asked for it. */
  private readonly view = computed<RemoteView | null>(() => {
    const port = this.inputs.port();
    if (!port) {
      return null;
    }
    const list = { page: this.listPage(), size: port.pageSize, isList: true };
    const view: RemoteView = { ...this.question(), ...(this.inputs.pager.requested() ?? list) };
    // A list ends by itself, with what the server says while it is read.
    return view.isList ? view : { ...view, page: Math.min(view.page, lastPageOf(view, port)) };
  });

  /** The port that serves this grid. */
  readonly connected = signal<RemotePort | null>(null);
  /** What waits for the answer. */
  private readonly held = signal<(() => void) | null>(null);
  /** The column whose header has focus since the user tried again: it goes to the rows. */
  private retriedFrom: string | null = null;
  private saidFailure: RemoteFailure | null = null;
  private readonly warned = new Set<RemoteProblem>();

  constructor(private readonly inputs: RemoteLinkInputs<T>) {}

  /** Runs `act` once the rows of the view are there; never when they fail or another act comes. */
  whenAnswered(act: () => void): void {
    if (untracked(this.inputs.port) === null) {
      act();
    } else {
      this.held.set(act);
    }
  }

  /** The same, and never when another source came meanwhile: `act` is about the rows of this one. */
  whenSourceAnswers(act: () => void): void {
    const port = untracked(this.inputs.port);
    this.whenAnswered(() => {
      if (port === this.inputs.port()) {
        act();
      }
    });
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
    this.showFirstPageAgain();
    this.addRowsNearEnd();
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
      // Then all starts again, with nothing answered.
      this.inputs.isPivotLost();
      const disconnect = untracked(() => port?.connect(this.inputs.owner)) ?? null;
      if (disconnect) {
        this.connected.set(port);
        onCleanup(() => {
          disconnect();
          // The same port is another connection, which has to be asked.
          this.connected.set(null);
        });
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

  /**
   * With other params the bound pager goes back to its first page, and in a list also with another
   * source, or none, which would be asked for every page of the old one (#776). The first value is
   * no change: a page that was saved is shown.
   */
  private showFirstPageAgain(): void {
    let last: { port: RemotePort | null; params: unknown } | null = null;
    effect(() => {
      const port = this.inputs.port();
      const params = port?.params();
      const isOtherSource = !!last?.port && last.port !== port;
      const hasOtherParams = last?.port === port && last.params !== params;
      last = { port, params };
      untracked(() => {
        const { pager } = this.inputs;
        const isOtherList = isOtherSource && !!pager.requested()?.isList;
        if (hasOtherParams || isOtherList) {
          pager.showFirst();
        }
      });
    });
  }

  /** Without a paginator the next rows come as the user nears the end; checked after each answer. */
  private addRowsNearEnd(): void {
    afterRenderEffect(() => {
      const { pager, isNearEnd, growWithRows, isReadingContent } = this.inputs;
      const port = this.connected();
      const isFree = port?.status() === 'ready' && port.hasMore() && this.isList();
      const isWanted = isNearEnd() && !growWithRows() && !isReadingContent();
      if (isFree && pager.requested() === null && isWanted) {
        untracked(() => this.addRows());
      }
    });
  }

  private addRows(): void {
    if (this.inputs.isAsTallAsRows()) {
      // Every row that comes makes the grid taller, so its end would be near for ever.
      this.warnOnce('noHeight');
      return;
    }
    if (this.isAtLastRows()) {
      const question = this.question();
      this.whenSourceAnswers(() => {
        if (question === this.question()) {
          this.inputs.announcer.announce(this.rowsLoadedText());
        }
      });
    }
    this.listPage.update((page) => page + 1);
  }

  /** The keyboard is on the last rows or groups, so who uses it hears of more; a scroll says nothing. */
  private isAtLastRows(): boolean {
    const { focus, rowModel, port } = this.inputs;
    const place = rowOfFocus(focus.active())?.place;
    if (place?.section !== 'data') {
      return false;
    }
    const lastRows = this.loaded() - (port()?.pageSize ?? 0);
    const index = rowModel.hasTopEntries() ? rowModel.topIndexAt(place.index) : place.index;
    // After a click the user scrolls, whatever cell has the focus.
    const isByKeyboard = focus.holds() && this.inputs.isLastInputKey();
    return isByKeyboard && index >= lastRows;
  }

  private rowsLoadedText(): string {
    const { texts, rowModel, port } = this.inputs;
    const { rowsLoaded, groupsLoaded } = texts();
    const total = port()?.count()?.total === undefined ? null : rowModel.shownCount();
    return (rowModel.hasServerGroups() ? groupsLoaded : rowsLoaded)(this.loaded(), total);
  }

  private failureText(): string | null {
    const texts = this.inputs.texts();
    const failure = this.failure();
    if (failure === null) {
      return null;
    }
    if (failure !== 'more') {
      return texts.rowsFailed;
    }
    return this.inputs.rowModel.hasServerGroups() ? texts.moreGroupsFailed : texts.moreRowsFailed;
  }

  private showStartOfNewView(): void {
    effect(() => {
      const answered = this.inputs.port()?.answered();
      if (answered) {
        untracked(() => {
          this.inputs.scrollToStart();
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
    const port = this.inputs.port();
    const act = this.held();
    if (port?.status() === 'loading') {
      return;
    }
    this.held.set(null);
    const failed = port?.failed();
    if (failed) {
      untracked(() => this.onFailure(failed));
    } else {
      untracked(() => act?.());
    }
  }

  /** Said once for each failure, not again when something else would have waited. */
  private onFailure(failed: RemoteFailure): void {
    this.retriedFrom = null;
    if (failed !== this.saidFailure) {
      this.saidFailure = failed;
      this.inputs.announcer.announce(this.failureText() ?? '');
    }
  }

  private warnOnce(problem: RemoteProblem): void {
    if (!this.warned.has(problem)) {
      this.warned.add(problem);
      warnOfRemote(problem);
    }
  }

  private warn(): void {
    afterRenderEffect(() => {
      const port = this.connected();
      if (!port) {
        return;
      }
      if (this.inputs.rowFilter()) {
        this.warnOnce('rowFilter');
      }
      if (this.inputs.groupBy().length > 0 && !port.canGroup && !port.isTree) {
        this.warnOnce('groupBy');
      }
      this.warnOfTree(port);
      const count = port.count();
      if (this.inputs.pager.requested() === null) {
        if (this.inputs.growWithRows()) {
          this.warnOnce('growWithRows');
        }
      } else if (count !== null && count.total === undefined && !isOnlyTotals(count.view)) {
        this.warnOnce(noTotalIn(count.view));
      }
    });
  }

  private warnOfTree(port: RemotePort): void {
    if (port.isTree && !this.inputs.isTree()) {
      this.warnOnce('treeParents');
    }
    if (this.inputs.parentId() && !port.isTree) {
      this.warnOnce(port.canPivot ? 'parentIdOfPivot' : 'parentIdOfRows');
    }
    if (this.inputs.lazyChildren()) {
      this.warnOnce('lazyChildren');
    }
  }
}

/** Whether a pivot has no groups, so no pages either. */
function isOnlyTotals({ pivot, groupBy }: RemoteView): boolean {
  return pivot !== null && groupBy.length === 0;
}

/** The warning of an answer without a total, by the function of the app that gives such answers. */
function noTotalIn({ pivot, groupBy }: RemoteView): RemoteProblem {
  if (pivot !== null) {
    return 'noTotalOfPivot';
  }
  return groupBy.length > 0 ? 'noTotalOfGroups' : 'noTotalOfRows';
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
  const question = (view: RemoteView): unknown => ({ ...view, page: 0, size: 0, isList: false });
  return isSameData(question(a), question(b));
}

function headerColumnOf(active: ActiveCell | null): string | null {
  const isHeader = active?.kind === 'cell' && active.place.section === 'header';
  return isHeader ? active.columnId : null;
}
