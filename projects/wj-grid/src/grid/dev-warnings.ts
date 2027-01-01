import { mayBeEditable } from '../core/logic/cell-fill';
import { type DataItem, appRowsOf } from '../core/logic/group-rows';
import type { RowSection } from '../core/logic/row-sections';
import { Signal, afterNextRender, afterRenderEffect, effect, isDevMode } from '@angular/core';
import { PlannedGroup, chainOf } from '../core/logic/column-groups';
import {
  closesWithGroup,
  emptyStates,
  firstById,
  showConditions,
} from '../core/logic/group-collapse';
import { MoveGroups, isArranged } from '../core/logic/column-moves';
import { duplicateIds } from '../core/logic/column-order';
import { MAX_COMBINED_LEVELS, combinedConditions } from '../core/logic/combined-filter';
import { conditionFit } from '../core/logic/filter-rows';
import type { RowKeys } from '../core/logic/grid-navigation';
import { repeatsHeader } from '../core/logic/header-description';
import { isPlainObject } from '../core/logic/plain-object';
import { usableWidth } from '../core/logic/resize-width';
import { sanitizeCombinedFilter, sanitizeFilters } from '../core/logic/sanitize-filters';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
} from '../core/model/wj-grid-combined-filter';
import type { WjGridFilters } from '../core/model/wj-grid-filter';
import type { WjGridRowExchange } from '../core/model/wj-grid-row-exchange';
import type { ExchangeGrid } from '../core/services/row-exchanges';
import type { WjGridRowSelection } from '../core/model/wj-grid-row-selection';
import type { WjGridState } from '../core/model/wj-grid-state';
import type { GroupRowCell } from './grid-view';
import { RowMinHeight, givenHeight } from './row-layout';

/** The rows `rowMinHeight` is checked on: enough to catch a bad function, cheap on any data. */
const ROW_MIN_HEIGHT_SCAN = 1000;

/**
 * The most rows a grid that grows with its rows draws before it warns (#268, D9): the largest
 * count, with 10 columns, whose first paint stays under 200 ms on the reference machine.
 */
export const GROW_WITH_ROWS_LIMIT = 1000;

/**
 * The tallest element, in px, that every browser lays out (#714): the limit of Firefox, which
 * ignores a taller height. Chrome and Safari stop at about 33.5 million.
 */
export const MAX_ROWS_HEIGHT = 17_895_697;

/** The inputs and computeds the dev-mode checks read. */
export interface DevWarningInputs<T> {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  /**
   * `columns` and the calculated ones (#886). Their component may come after the grid, so what
   * misses a column looks for it after a render.
   */
  readonly dataColumns: Signal<readonly WjGridColumn<T>[]>;
  /** The `selectOnClick` and `cellSelection` inputs (#276, D5). */
  readonly selectOnClick: Signal<boolean>;
  readonly cellSelection: Signal<boolean>;
  /** The `rowSelection` input (#275). */
  readonly rowSelection: Signal<WjGridRowSelection | undefined>;
  readonly columnGroups: Signal<readonly WjGridColumnGroup[]>;
  /** The `filters` model (#272). */
  readonly filters: Signal<WjGridFilters>;
  /** `RowModel.canAskBoth`: whether a filter may have conditions and values (#884). */
  readonly canAskBoth: Signal<boolean>;
  /** The `combinedFilter` model (#787). */
  readonly combinedFilter: Signal<WjGridCombinedFilter | null>;
  /** The `showFilterRow` input (#273). */
  readonly showFilterRow: Signal<boolean>;
  readonly order: Signal<readonly string[]>;
  readonly widths: Signal<Readonly<Record<string, number>>>;
  readonly ariaLabel: Signal<string | undefined>;
  readonly ariaLabelledby: Signal<string | undefined>;
  readonly initialState: Signal<WjGridState | undefined>;
  /**
   * The keys of each section (#270); the data section holds every view row's key, so a key
   * repeated on two pages is reported (#269, D3).
   */
  readonly sectionKeys: Signal<RowKeys>;
  /** `RowModel.items`, the row height function and the density's row height in rem (#268). */
  readonly items: Signal<readonly DataItem<T>[]>;
  readonly rowMinHeight: Signal<RowMinHeight<T> | undefined>;
  readonly baseRowHeight: Signal<number>;
  /** The `cardBelow` input (#328, D1). */
  readonly cardBelow: Signal<number | undefined>;
  /** The `growWithRows` input (#268, D9). */
  readonly growWithRows: Signal<boolean>;
  /** The height of all the rows, in px (#714). */
  readonly rowsHeight: Signal<number>;
  /** `ColumnModel.resolved`. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** `ColumnModel.alwaysShown`. */
  readonly alwaysShown: Signal<string | undefined>;
  readonly flashChanges: Signal<boolean>;
  /** The `parentId` input, the `groupBy` model and the rows below themselves (#286). */
  readonly parentId: Signal<unknown>;
  readonly lazyChildren: Signal<unknown>;
  readonly isTree: Signal<boolean>;
  /** The app gives a `wjGridRowDetail` template (#287). */
  readonly hasRowDetails: Signal<boolean>;
  /** The `moveRows` input is on, and whether there is a menu to move rows with (#289). */
  readonly movesRows: Signal<boolean>;
  /** The `rowExchange` input, and the other grids of its group. */
  readonly rowExchange: Signal<WjGridRowExchange | undefined>;
  readonly exchangeGrids: Signal<readonly ExchangeGrid[]>;
  readonly hasCellMenu: Signal<boolean>;
  /** Why `isFullWidthRow` does nothing (#288). */
  readonly fullWidthProblem: Signal<'template' | 'tree' | null>;
  readonly groupBy: Signal<readonly string[]>;
  readonly circularRows: Signal<readonly unknown[]>;
  /** The `rowId` input is given. */
  readonly hasRowId: Signal<boolean>;
  /** `GridView.groupRows`, and the grid's element, for the label templates as rendered. */
  readonly groupRows: Signal<readonly (readonly GroupRowCell[])[]>;
  readonly host: HTMLElement;
}

/**
 * Warns, in dev mode, about inputs the grid corrects or ignores: duplicate row keys, widths it
 * ignores or clamps, a repeated order, a hidden column the user cannot show, column groups it
 * cannot draw, a `showWhen` it ignores, a kept group the declared columns split, a header
 * description that repeats the header, a group label that holds a focusable element, a changed
 * `initialState`, a `rowMinHeight` value replaced by the base height, a grid that grows with
 * more rows than it draws quickly, rows higher in all than a browser can lay out, a `cardBelow`
 * it cannot use, a filter it cannot apply, no accessible name.
 * Each problem once. Call it in an injection context (the component's constructor).
 */
export function warnInDevMode<T>(inputs: DevWarningInputs<T>): void {
  warnOfDuplicateKeys(inputs);
  // Each problem once per key: a column and value for the widths.
  const warned = new Set<string>();
  const warnOnce: WarnOnce = (key, message) => {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(message);
    }
  };
  warnOfBadWidths(inputs, warnOnce);
  warnOfRepeatedOrder(inputs, warnOnce);
  warnOfUnhideableHiddenColumn(inputs, warnOnce);
  warnOfBadColumnGroups(inputs, warnOnce);
  warnOfIgnoredShowWhen(inputs, warnOnce);
  warnOfSplitKeptGroups(inputs, warnOnce);
  warnOfRepeatedDescriptions(inputs, warnOnce);
  warnOfFocusableLabels(inputs, warnOnce);
  warnOfChangedInitialState(inputs, warnOnce);
  warnOfReplacedRowHeights(inputs, warnOnce);
  warnOfManyGrownRows(inputs, warnOnce);
  warnOfRowsOutOfReach(inputs, warnOnce);
  warnOfBadCardBelow(inputs, warnOnce);
  warnOfBadFilters(inputs, warnOnce);
  warnOfBadCombinedFilter(inputs, warnOnce);
  warnOfUselessFilterRow(inputs, warnOnce);
  warnOfUselessSelector(inputs, warnOnce);
  warnOfSpanningControls(inputs, warnOnce);
  warnOfUselessMoving(inputs, warnOnce);
  warnOfTwoMeaningsOfClick(inputs, warnOnce);
  warnOfEditingWithoutRowId(inputs, warnOnce);
  warnOfFlashWithoutRowId(inputs, warnOnce);
  warnOfBadTree(inputs, warnOnce);
  warnOfUnusedDetails(inputs, warnOnce);
  warnOfUselessFullWidthRow(inputs, warnOnce);
  warnAfterFirstRender(inputs);
}

/** A second paginator bound to one grid: it is ignored (#269). */
export function warnOfSecondPager(): void {
  if (isDevMode()) {
    console.warn(
      'wj-grid: a second paginator is bound to this grid and is ignored; bind one paginator per grid.',
    );
  }
}

/** A second search bound to one grid: it is ignored (#882, D13). */
export function warnOfSecondFind(): void {
  if (isDevMode()) {
    console.warn(
      'wj-grid: a second wj-grid-find is bound to this grid and is ignored; bind one per grid.',
    );
  }
}

/** Second notes bound to one grid: they are ignored (#892, D14). */
export function warnOfSecondNotes(): void {
  if (isDevMode()) {
    console.warn(
      'wj-grid: a second wj-grid-notes is bound to this grid and is ignored; bind one per grid.',
    );
  }
}

/** Rows of a server that the grid cannot show as asked (#283); each is said once. */
export function warnOfRemote(problem: RemoteProblem): void {
  if (isDevMode()) {
    console.warn(`wj-grid: ${REMOTE_PROBLEMS[problem]}`);
  }
}

export type RemoteProblem = keyof typeof REMOTE_PROBLEMS;

const REMOTE_PROBLEMS = {
  notRemote: '"remote" was not made by a function such as wjGridRemoteRows; it is ignored.',
  shared: 'the "remote" of this grid serves another grid; make one for each.',
  rowFilter:
    '"rowFilter" does nothing with "remote", as a server cannot run it; send it as params.',
  groupBy: '"groupBy" with "remote" needs "loadGroups", as the grid has only some of the rows.',
  parentIdOfRows: parentIdWith('wjGridRemoteRows'),
  parentIdOfPivot: parentIdWith('wjGridRemotePivot'),
  treeParents:
    'wjGridRemoteTree needs "rowId" and "parentId"; only the top rows are shown, as a list.',
  lazyChildren:
    '"lazyChildren" does nothing with "remote"; use the "childCount" of wjGridRemoteTree.',
  growWithRows:
    'with "remote" and "growWithRows" the grid shows the first rows only; add a wj-grid-paginator.',
  noHeight:
    'a grid with "remote" and no paginator needs a height, or it would read every row; it stops here.',
  noTotalOfRows: noTotalOf('load'),
  noTotalOfGroups: noTotalOf('loadGroups'),
  noTotalOfPivot: noTotalOf('loadPivot'),
} as const;

/** `parentId` with rows that this function made, which are no tree. */
function parentIdWith(maker: string): string {
  return `"parentId" does nothing with ${maker}; read the rows of a tree with wjGridRemoteTree.`;
}

/** A paginator, and answers of this function of the app without a total. */
function noTotalOf(load: string): string {
  return `the paginator needs the "total" of the answers of "${load}"; it counts what is loaded.`;
}

/** Logs `message` the first time `key` is seen. */
type WarnOnce = (key: string, message: string) => void;

/** A warning and the key that logs it once. */
interface Warning {
  readonly key: string;
  readonly message: string;
}

/** The input each section comes from, for the warning. */
const SECTION_INPUTS: Readonly<Record<RowSection, string>> = {
  top: 'pinnedTopRows',
  data: 'rows',
  bottom: 'pinnedBottomRows',
};

/** Duplicate keys within one section, once per section; a key shared across sections is fine. */
function warnOfDuplicateKeys<T>(inputs: DevWarningInputs<T>): void {
  const warned = new Set<RowSection>();
  effect(() => {
    const sectionKeys = inputs.sectionKeys();
    for (const section of ['top', 'data', 'bottom'] as const) {
      const keys = sectionKeys[section];
      if (!warned.has(section) && new Set(keys).size !== keys.length) {
        warned.add(section);
        console.warn(
          `wj-grid: duplicate row keys in ${SECTION_INPUTS[section]}; set a unique rowId.`,
        );
      }
    }
  });
}

/** A resizable column's `maxWidth` below its minimum, and a `widths` entry ignored or clamped. */
function warnOfBadWidths<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const widths = inputs.widths();
    for (const column of inputs.resolved()) {
      if (!column.source.resizable) {
        continue;
      }
      const problems = [maxWidthProblemOf(column), widthProblemOf(column, widths)];
      for (const problem of problems) {
        if (problem) {
          warnOnce(problem.key, problem.message);
        }
      }
    }
  });
}

function maxWidthProblemOf<T>({ id, source, bounds }: WjGridResolvedColumn<T>): Warning | null {
  if (source.maxWidth === undefined || source.maxWidth >= bounds.min) {
    return null;
  }
  return {
    key: `${id}:max=${source.maxWidth}`,
    message: `wj-grid: column "${id}" has a maxWidth below its minimum; the maximum is raised.`,
  };
}

function widthProblemOf<T>(
  { id, bounds }: WjGridResolvedColumn<T>,
  widths: Readonly<Record<string, number>>,
): Warning | null {
  if (!Object.hasOwn(widths, id)) {
    return null;
  }
  const value = widths[id];
  if (!usableWidth(value)) {
    return {
      key: `${id}=${value}`,
      message: `wj-grid: widths["${id}"] is not a positive number; it is ignored.`,
    };
  }
  if (value < bounds.min || value > bounds.max) {
    return {
      key: `${id}=${value}`,
      message: `wj-grid: column "${id}" has a width outside its bounds; it is clamped.`,
    };
  }
  return null;
}

/** A `cardBelow` that is no width: the grid stays a table (#328, D1). */
function warnOfBadCardBelow<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const cardBelow = inputs.cardBelow();
    if (cardBelow !== undefined && !usableWidth(cardBelow)) {
      warnOnce(
        'card-below',
        'wj-grid: cardBelow must be a positive number of rem; the card layout is off.',
      );
    }
  });
}

/** A filter the grid ignores for good; one that is only unfinished is no mistake (#272, D3). */
function warnOfBadFilters<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const filters = sanitizeFilters(inputs.filters());
    for (const { key, message } of filterProblems(inputs.columns(), filters)) {
      warnOnce(key, message);
    }
    const ids = inputs.canAskBoth() ? [] : Object.keys(filters);
    for (const id of ids.filter((columnId) => filters[columnId].andValues)) {
      warnOnce(
        `filter:${id}:andValues`,
        `wj-grid: the "andValues" of the filter of column "${id}" is ignored: this [remote] does ` +
          'not have "conditionsWithValues".',
      );
    }
  });
}

/** What the grid ignores for good of the filter across columns (#787, D4). */
function warnOfBadCombinedFilter<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    for (const problem of combinedProblems(inputs.columns(), inputs.combinedFilter())) {
      warnOnce(problem.key, problem.message);
    }
  });
}

/** A filter row with nothing to filter is not drawn (#273, D12). */
function warnOfUselessFilterRow<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect(() => {
    const columns = inputs.dataColumns();
    if (
      inputs.showFilterRow() &&
      columns.length > 0 &&
      !columns.some((column) => column.filterable)
    ) {
      warnOnce(
        'showFilterRow',
        'wj-grid: "showFilterRow" is on but no column is filterable; no row is shown.',
      );
    }
  });
}

/** Checkboxes for rows that cannot be selected are not drawn (#275, D6). */
function warnOfUselessSelector<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const selector = inputs.columns().find((column) => column.rowSelector);
    if (selector && inputs.rowSelection() === undefined) {
      warnOnce(
        'rowSelector',
        `wj-grid: column "${selector.id}" has "rowSelector" but the grid has no "rowSelection"; ` +
          'the column is not shown.',
      );
    }
  });
}

/** Rows that move need keys, and something to start from (#289, D2, D4). */
function warnOfUselessMoving<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const handles = inputs.columns().find((column) => column.rowHandle);
    const exchange = inputs.rowExchange();
    if (handles && !inputs.movesRows() && !exchange) {
      warnOnce(
        'rowHandle',
        `wj-grid: column "${handles.id}" has "rowHandle" but the grid has no "moveRows", nor ` +
          '"rowExchange"; the column is not shown.',
      );
    }
    if (inputs.movesRows() && !inputs.hasRowId()) {
      warnOnce('moveRows', 'wj-grid: "moveRows" needs "rowId"; no row can be moved.');
    }
    if (exchange && handles && !inputs.hasRowId()) {
      warnOnce('rowExchange', 'wj-grid: "rowExchange" needs "rowId"; no row can be given.');
    }
    if (exchange && inputs.exchangeGrids().some((grid) => grid.exchange()?.id === exchange.id)) {
      warnOnce(
        'rowExchangeId',
        `wj-grid: two grids of the group "${exchange.group}" have the "rowExchange" id ` +
          `"${exchange.id}"; rows may go to the wrong one.`,
      );
    }
    if (inputs.movesRows() && !handles && !inputs.hasCellMenu()) {
      warnOnce(
        'moveRowsHandle',
        'wj-grid: "moveRows" needs a column with "rowHandle", or "cellMenu", for the user to move rows.',
      );
    }
  });
}

/** Each row has its own checkbox (#288, D12), and its own number (#883). */
function warnOfSpanningControls<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    for (const column of inputs.columns()) {
      const flag = (['rowSelector', 'rowNumber'] as const).find((name) => column[name]);
      const spans = (['spanRows', 'spanColumns'] as const).filter((name) => column[name]);
      for (const span of flag ? spans : []) {
        warnOnce(span, `wj-grid: column "${column.id}" has "${flag}": "${span}" is ignored.`);
      }
    }
  });
}

/** A changed row that is a new object is another row without `rowId` (#279, D1). */
function warnOfEditingWithoutRowId<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const column = inputs.columns().find((candidate) => mayBeEditable(candidate));
    if (column && !inputs.hasRowId()) {
      warnOnce(
        'editable',
        `wj-grid: column "${column.id}" is "editable" but the grid has no "rowId"; focus and an ` +
          'open field are lost, errors are not announced and undo finds no cell when the app replaces ' +
          'the row objects.',
      );
    }
  });
}

/** A changed row that is a new object is another row without `rowId` (#284, D1). */
function warnOfFlashWithoutRowId<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    if (inputs.flashChanges() && !inputs.hasRowId()) {
      warnOnce(
        'flashChanges',
        'wj-grid: "flashChanges" needs "rowId" to tell a changed row from a new one.',
      );
    }
  });
}

/** Rows that cannot be a tree as asked (#286, D1, D2, D4). */
function warnOfBadTree<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    if (!inputs.parentId()) {
      if (inputs.lazyChildren()) {
        warnOnce('lazyChildren', 'wj-grid: "lazyChildren" needs "parentId".');
      }
      return;
    }
    if (!inputs.hasRowId()) {
      warnOnce('parentId', 'wj-grid: "parentId" needs "rowId"; the rows are shown as a list.');
    }
    if (inputs.isTree() && inputs.groupBy().length > 0) {
      warnOnce('tree-groupBy', 'wj-grid: "groupBy" does nothing with "parentId".');
    }
    for (const key of inputs.circularRows()) {
      warnOnce(
        `tree-circle:${String(key)}`,
        `wj-grid: the row "${String(key)}" is below itself by "parentId"; it is shown at the top.`,
      );
    }
  });
}

/** Details that cannot be shown (#287, D10). */
function warnOfUnusedDetails<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    if (!inputs.hasRowDetails()) {
      return;
    }
    if (!inputs.hasRowId()) {
      warnOnce('row-detail', 'wj-grid: "wjGridRowDetail" needs "rowId"; no row has details.');
    } else if (inputs.parentId()) {
      warnOnce('row-detail-tree', 'wj-grid: "wjGridRowDetail" does nothing with "parentId".');
    }
  });
}

/** Rows that cannot be one cell are drawn as the others (#288, D12). */
function warnOfUselessFullWidthRow<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const problem = inputs.fullWidthProblem();
    if (problem === 'template') {
      warnOnce(
        'isFullWidthRow',
        'wj-grid: "isFullWidthRow" needs an ng-template[wjGridFullWidthRow] inside the grid; it is ignored.',
      );
    } else if (problem === 'tree') {
      warnOnce('isFullWidthRow-tree', 'wj-grid: "isFullWidthRow" does nothing with "parentId".');
    }
  });
}

/** A click cannot both select a row and start a range (#276, D5). */
function warnOfTwoMeaningsOfClick<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    if (inputs.selectOnClick() && inputs.cellSelection()) {
      warnOnce(
        'selectOnClick',
        'wj-grid: "selectOnClick" does nothing in a table with "cellSelection": a click there ' +
          'starts a range of cells.',
      );
    }
  });
}

/** Each filter of a column that is not filterable, and each condition not for its column. */
export function filterProblems<T>(
  columns: readonly WjGridColumn<T>[],
  filters: WjGridFilters,
): readonly Warning[] {
  return columns
    .filter((column) => Object.hasOwn(filters, column.id))
    .flatMap((column) => {
      if (!column.filterable) {
        return [
          {
            key: `filter:${column.id}`,
            message: `wj-grid: column "${column.id}" has a filter but is not filterable; the filter is ignored.`,
          },
        ];
      }
      const type = column.type ?? 'text';
      return (filters[column.id].conditions ?? [])
        .filter((condition) => conditionFit(condition, type, (text) => text) === 'wrong')
        .map(({ operator }) => ({
          key: `filter:${column.id}:${operator}`,
          message: `wj-grid: the "${operator}" condition on the ${type} column "${column.id}" does not fit it; it is ignored.`,
        }));
    });
}

/**
 * Each condition across columns that is not for its column, and groups too deep to be read. A
 * column that is not there is no mistake: a saved view may be older than the columns.
 */
export function combinedProblems<T>(
  columns: readonly WjGridColumn<T>[],
  bound: WjGridCombinedFilter | null,
): readonly Warning[] {
  const filter = sanitizeCombinedFilter(bound);
  const problems = (filter ? combinedConditions(filter) : []).map((condition) => {
    const column = columns.find(({ id }) => id === condition.columnId);
    return column ? combinedConditionProblem(column, condition) : null;
  });
  if (isTooDeep(bound)) {
    problems.push({
      key: 'combined-depth',
      message:
        `wj-grid: combinedFilter has a group below ${MAX_COMBINED_LEVELS} levels of groups; ` +
        'it is left out.',
    });
  }
  return problems.filter((problem) => problem !== null);
}

function combinedConditionProblem<T>(
  { id, filterable, type = 'text' }: WjGridColumn<T>,
  condition: WjGridCombinedCondition,
): Warning | null {
  if (!filterable) {
    return {
      key: `combined:${id}`,
      message:
        `wj-grid: combinedFilter has a condition on the column "${id}", which is not filterable; ` +
        'it is ignored.',
    };
  }
  if ('values' in condition || conditionFit(condition, type, (text) => text) !== 'wrong') {
    return null;
  }
  const { operator } = condition;
  return {
    key: `combined:${id}:${operator}`,
    message:
      `wj-grid: the "${operator}" condition of combinedFilter does not fit the ${type} column ` +
      `"${id}"; it is ignored.`,
  };
}

/** Whether a group is below the last level; it stops there, whatever the depth. */
function isTooDeep(item: unknown, level = 1): boolean {
  if (!isPlainObject(item) || !Array.isArray(item['items'])) {
    return false;
  }
  return level > MAX_COMBINED_LEVELS || item['items'].some((each) => isTooDeep(each, level + 1));
}

function warnOfRepeatedOrder<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const repeated = duplicateIds(inputs.order());
    if (repeated.length > 0) {
      warnOnce(
        'order-duplicates',
        `wj-grid: order repeats ${repeated.map((id) => `"${id}"`).join(', ')}; the first wins.`,
      );
    }
  });
}

/** A column declared hidden that the user cannot show again. */
function warnOfUnhideableHiddenColumn<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const keep = inputs.alwaysShown();
    for (const c of inputs.columns()) {
      if (c.visible === false && (!c.hideable || c.id === keep)) {
        warnOnce(
          'visible-not-hideable',
          `wj-grid: column "${c.id}" has visible: false but the user cannot hide it; it is shown.`,
        );
      }
    }
  });
}

/** Groups the header cannot draw as declared (#264): each problem once. */
function warnOfBadColumnGroups<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect(() => {
    for (const problem of columnGroupProblems(inputs.dataColumns(), inputs.columnGroups())) {
      warnOnce(problem.key, problem.message);
    }
  });
}

/** A `showWhen` the grid ignores (#264, PR 2; #888, D8): each problem once. */
function warnOfIgnoredShowWhen<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect(() => {
    const columns = inputs.dataColumns();
    for (const problem of showWhenProblems(columns, inputs.alwaysShown(), inputs.columnGroups())) {
      warnOnce(problem.key, problem.message);
    }
  });
}

/** A header description equal to the header, which the grid ignores (#451, D4). */
function warnOfRepeatedDescriptions<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    for (const problem of repeatedDescriptionProblems(inputs.columns(), inputs.columnGroups())) {
      warnOnce(problem.key, problem.message);
    }
  });
}

/** Each column and group whose `headerDescription` repeats its `header`. */
export function repeatedDescriptionProblems<T>(
  columns: readonly WjGridColumn<T>[],
  groups: readonly WjGridColumnGroup[],
): readonly Warning[] {
  const problem = (kind: 'column' | 'group', id: string): Warning => ({
    key: `description:${kind}:${id}`,
    message: `wj-grid: ${kind} "${id}" has a headerDescription equal to its header; it is ignored.`,
  });
  return [
    ...columns.filter(repeatsHeader).map((column) => problem('column', column.id)),
    ...groups.filter(repeatsHeader).map((group) => problem('group', group.id)),
  ];
}

/** A kept group the declared column order splits (#447, § 9): each group once. */
function warnOfSplitKeptGroups<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    for (const problem of splitKeptGroupProblems(inputs.columns(), inputs.columnGroups())) {
      warnOnce(problem.key, problem.message);
    }
  });
}

/**
 * Each kept group whose columns do not form one run in the declared column order, every column
 * unpinned. A saved `order` is user data and never warns.
 */
export function splitKeptGroupProblems<T>(
  columns: readonly WjGridColumn<T>[],
  groups: readonly WjGridColumnGroup[],
): readonly Warning[] {
  const planned = new Map<string, PlannedGroup>();
  const kept = new Set<string>();
  for (const group of groups) {
    if (!planned.has(group.id)) {
      planned.set(group.id, { header: group.header, parent: group.parent });
      if (group.keepTogether) {
        kept.add(group.id);
      }
    }
  }
  const chains = new Map(
    columns.map((column) => [column.id, chainOf(column.columnGroup, planned)]),
  );
  const order = columns.map((column) => column.id);
  const unpinned = new Map();
  return [...kept]
    .filter((groupId) => {
      const one: MoveGroups = { chains, kept: new Set([groupId]) };
      return !isArranged(order, one, unpinned);
    })
    .map((groupId) => ({
      key: `kept-group-split:${groupId}`,
      message: `wj-grid: the columns of kept column group "${groupId}" are not declared next to each other; the grid shows them in one run.`,
    }));
}

/**
 * The always-shown column with a `showWhen` (it is never hidden), a group with one and no parent,
 * and a group whose columns all hide in one of its states (collapse does not apply to it).
 */
export function showWhenProblems<T>(
  columns: readonly WjGridColumn<T>[],
  alwaysShown: string | undefined,
  groups: readonly WjGridColumnGroup[],
): readonly Warning[] {
  const always = columns.filter((column) => column.id === alwaysShown && closesWithGroup(column));
  const outer = groups.filter((group) => group.parent === undefined && closesWithGroup(group));
  const conditions = showConditions(columns, firstById(groups));
  return [
    ...always.map(({ id }) => ({
      key: `show-when-always-shown:${id}`,
      message: `wj-grid: column "${id}" is always shown; its showWhen is ignored.`,
    })),
    ...outer.map(({ id }) => ({
      key: `show-when-no-parent:${id}`,
      message: `wj-grid: column group "${id}" has a showWhen but no parent; it is always shown.`,
    })),
    ...[...emptyStates(columns, alwaysShown, conditions)].map(([group, state]) => ({
      key: `show-when-empty:${group}`,
      message: `wj-grid: column group "${group}" would show no column when ${state}; it does not collapse.`,
    })),
  ];
}

/**
 * A repeated group id, a column or a parent naming an unknown group, a cycle of parents, and a
 * group with no column in it or in a group under it.
 */
export function columnGroupProblems<T>(
  columns: readonly WjGridColumn<T>[],
  groups: readonly WjGridColumnGroup[],
): readonly Warning[] {
  const byId = new Map<string, PlannedGroup>();
  const problems: Warning[] = [];
  for (const group of groups) {
    if (byId.has(group.id)) {
      problems.push({
        key: `group-duplicate:${group.id}`,
        message: `wj-grid: column group "${group.id}" is declared twice; the first wins, including keepTogether.`,
      });
    } else {
      byId.set(group.id, { header: group.header, parent: group.parent });
    }
  }
  return [
    ...problems,
    ...unknownGroupProblems(columns, byId),
    ...cycleProblems(byId),
    ...emptyGroupProblems(columns, byId),
  ];
}

function unknownGroupProblems<T>(
  columns: readonly WjGridColumn<T>[],
  groups: ReadonlyMap<string, PlannedGroup>,
): Warning[] {
  const problems: Warning[] = [];
  for (const { id, columnGroup } of columns) {
    if (columnGroup !== undefined && !groups.has(columnGroup)) {
      problems.push({
        key: `group-unknown:${id}`,
        message: `wj-grid: column "${id}" names an unknown column group "${columnGroup}"; it has no group.`,
      });
    }
  }
  for (const [id, { parent }] of groups) {
    if (parent !== undefined && !groups.has(parent)) {
      problems.push({
        key: `group-parent:${id}`,
        message: `wj-grid: column group "${id}" names an unknown parent "${parent}"; it is drawn at the top.`,
      });
    }
  }
  return problems;
}

/** Each cycle of parents once, named by its ids from the first one met. */
function cycleProblems(groups: ReadonlyMap<string, PlannedGroup>): Warning[] {
  const reported = new Set<string>();
  const problems: Warning[] = [];
  for (const id of groups.keys()) {
    const cycle = cycleFrom(id, groups);
    if (cycle.length > 0 && !cycle.some((member) => reported.has(member))) {
      cycle.forEach((member) => reported.add(member));
      problems.push({
        key: `group-cycle:${cycle[0]}`,
        message: `wj-grid: column groups ${cycle.map((member) => `"${member}"`).join(', ')} are each other's parents; the chain is cut.`,
      });
    }
  }
  return problems;
}

/** The ids of the cycle the parents of `id` run into, or none. */
function cycleFrom(id: string, groups: ReadonlyMap<string, PlannedGroup>): readonly string[] {
  const chain: string[] = [];
  let current: string | undefined = id;
  while (current !== undefined && groups.has(current)) {
    const seen = chain.indexOf(current);
    if (seen >= 0) {
      return chain.slice(seen);
    }
    chain.push(current);
    current = groups.get(current)!.parent;
  }
  return [];
}

function emptyGroupProblems<T>(
  columns: readonly WjGridColumn<T>[],
  groups: ReadonlyMap<string, PlannedGroup>,
): Warning[] {
  const used = new Set(columns.flatMap((column) => chainOf(column.columnGroup, groups)));
  return [...groups.keys()]
    .filter((id) => !used.has(id))
    .map((id) => ({
      key: `group-empty:${id}`,
      message: `wj-grid: column group "${id}" has no column; it is not drawn.`,
    }));
}

/** What takes focus: a group label template must hold none (#451, D11). */
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable]';

/** `initialState` is read once (#266, D4): a later value is ignored. */
function warnOfChangedInitialState<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  let first: { value: WjGridState | undefined } | null = null;
  effect(() => {
    const value = inputs.initialState();
    if (first === null) {
      first = { value };
    } else if (value !== first.value) {
      warnOnce(
        'initialState',
        'wj-grid: initialState is read once, before the first render; a later value is ignored. ' +
          'Call setState() to restore a state.',
      );
    }
  });
}

/** Warns of a group label template, as rendered, that holds a focusable element (#451, D11). */
function warnOfFocusableLabels<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect({
    read: () => {
      const cells = inputs.groupRows().flat();
      for (const label of inputs.host.querySelectorAll(
        '[data-wj-grid-group] .header-text[inert]',
      )) {
        const key = label.closest('[data-wj-grid-group]')?.getAttribute('data-wj-grid-group');
        const groupId = cells.find((cell) => cell.key === key)?.groupId;
        if (groupId !== undefined && label.querySelector(FOCUSABLE) !== null) {
          warnOnce(
            `label:${groupId}`,
            `wj-grid: group "${groupId}" has a label with a focusable element; it never takes ` +
              'focus, so put the action in the group menu.',
          );
        }
      }
    },
  });
}

/** No accessible name, and a `hideBelow` on the column that never hides. */
function warnAfterFirstRender<T>(inputs: DevWarningInputs<T>): void {
  afterNextRender(() => {
    if (!inputs.ariaLabel() && !inputs.ariaLabelledby()) {
      console.warn('wj-grid: the grid has no accessible name; set ariaLabel or ariaLabelledby.');
    }
    const keep = inputs.columns().find((column) => column.id === inputs.alwaysShown());
    if (keep?.hideBelow !== undefined) {
      console.warn(
        `wj-grid: column "${keep.id}" never hides (it is the row header, or the first declared ` +
          'column that has data); ' +
          'its hideBelow is ignored.',
      );
    }
  });
}

/**
 * A `rowMinHeight` value that is not a number of rem at least the base height, which the grid
 * replaces (#268, D2): the first such row, from a scan of the first rows.
 */
function warnOfReplacedRowHeights<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const rowMinHeight = inputs.rowMinHeight();
    if (rowMinHeight === undefined) {
      return;
    }
    const base = inputs.baseRowHeight();
    const items = appRowsOf(inputs.items());
    const scanned = Math.min(items.length, ROW_MIN_HEIGHT_SCAN);
    for (let index = 0; index < scanned; index++) {
      const value = rowMinHeight(items[index]);
      if (givenHeight(value, base) !== value) {
        warnOnce(
          `row-min-height:${index}=${value}`,
          `wj-grid: rowMinHeight gives ${value} for row ${index}, not a number of rem at least ` +
            `the row height of the density (${base}); the row takes the row height.`,
        );
        return;
      }
    }
  });
}

/**
 * A grid that grows with its rows and draws more of them than `GROW_WITH_ROWS_LIMIT` (D9). Read
 * after render: a view effect runs before the parent's template pass, so before a sibling
 * paginator binds and cuts the rows to its range (#269).
 */
function warnOfManyGrownRows<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect(() => {
    const count = inputs.items().length;
    if (inputs.growWithRows() && count > GROW_WITH_ROWS_LIMIT) {
      warnOnce(
        'grow-with-rows',
        `wj-grid: growWithRows draws all ${count} rows; above ${GROW_WITH_ROWS_LIMIT} the ` +
          'first paint slows down, so give the grid a height and let it scroll instead.',
      );
    }
  });
}

/** Rows past the tallest element of a browser: nobody can scroll to them (#714). */
function warnOfRowsOutOfReach<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  afterRenderEffect(() => {
    if (inputs.rowsHeight() > MAX_ROWS_HEIGHT) {
      warnOnce(
        'rows-height',
        `wj-grid: the ${inputs.items().length} rows are higher in all than a browser can lay ` +
          'out, so the last ones cannot be reached; show them in pages.',
      );
    }
  });
}
