import type { WjGridTextSource } from '../i18n/text-source';
import { filterText, joinedText } from '../logic/filter-text';
import { wordsOf } from '../logic/quick-filter';
import { isSameFilter } from '../logic/same-filter';
import { isHiddenByUser } from '../logic/shown-columns';
import type { WjGridColumnBase, WjGridFilterValue } from '../model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { WjGridState } from '../model/wj-grid-state';
import { StateColumns } from './state-columns';

/** What the words are made with. */
export interface StateWording {
  /** All the columns of the app, also those the model does not know. */
  readonly columns: readonly WjGridColumnBase<never>[];
  /** The values with a label, by column id. */
  readonly values: ReadonlyMap<string, readonly WjGridFilterValue[]>;
  readonly intl: WjGridTextSource;
  /** `textFold` of the language of the grid. */
  readonly fold: (text: string) => string;
}

/** What differs between two states, in the words that the grid announces (#894, D11). */
export function stateChanges(
  before: WjGridState,
  after: WjGridState,
  wording: StateWording,
): readonly string[] {
  const columns = new StateColumns(wording.columns, after, wording.fold);
  return [
    ...sortChange(before, after, columns, wording),
    ...filterChanges(before, after, columns, wording),
    ...groupChange(before, after, columns, wording),
    ...columnChanges(before, after, wording),
  ];
}

/** The filters that take effect beside those of an answer, whose columns are `asked` (#894, D9). */
export function keptFilters(
  state: WjGridState,
  asked: ReadonlySet<string>,
  wording: StateWording,
): readonly string[] {
  const texts = wording.intl.texts();
  const columns = new StateColumns(wording.columns, state, wording.fold);
  const filters = new Map(Object.entries(state.filters ?? {}));
  const search = (state.quickFilter ?? '').trim();
  return [
    ...columns.inOrder(filters.keys()).flatMap((id) => {
      const filter = asked.has(id) ? null : columns.effective(id, filters.get(id)!);
      return filter ? [filterWords(id, filter, columns, wording)] : [];
    }),
    ...(columns.hasCombinedFilter(state) ? [texts.combinedFilterSet] : []),
    ...(wordsOf(search, wording.fold).length > 0
      ? [texts.filterSet(texts.quickFilter, search)]
      : []),
  ];
}

function sortChange(
  { sort: old = [] }: WjGridState,
  { sort = [] }: WjGridState,
  columns: StateColumns,
  { intl }: StateWording,
): readonly string[] {
  if (JSON.stringify(old) === JSON.stringify(sort)) {
    return [];
  }
  const texts = intl.texts();
  const keys = sort.map(({ columnId, direction }) => ({
    header: columns.headerOf(columnId),
    direction: direction === 'asc' ? texts.sortAscending : texts.sortDescending,
  }));
  return [keys.length > 0 ? texts.sortedBy(keys) : texts.notSorted];
}

function filterChanges(
  before: WjGridState,
  after: WjGridState,
  columns: StateColumns,
  wording: StateWording,
): readonly string[] {
  const texts = wording.intl.texts();
  const old = new Map(Object.entries(before.filters ?? {}));
  const now = new Map(Object.entries(after.filters ?? {}));
  const changed = columns
    .inOrder([...old.keys(), ...now.keys()])
    .filter((id) => !isSameFilter(old.get(id) ?? null, now.get(id) ?? null));
  return [
    ...changed.map((id) => {
      const filter = now.get(id);
      return filter
        ? filterWords(id, filter, columns, wording)
        : texts.filterRemoved(columns.headerOf(id));
    }),
    ...(before.combinedFilter && !after.combinedFilter ? [texts.combinedFilterRemoved] : []),
    ...(before.quickFilter && !after.quickFilter ? [texts.quickFilterRemoved] : []),
  ];
}

function filterWords(
  columnId: string,
  filter: WjGridColumnFilter,
  columns: StateColumns,
  { intl, values }: StateWording,
): string {
  const texts = intl.texts();
  const words =
    labelsText(filter, values.get(columnId) ?? [], intl) ??
    filterText(filter, columns.typeOf(columnId, filter), intl.locale(), texts);
  return texts.filterSet(columns.headerOf(columnId), words);
}

/** "Open or Late" for a set whose labels are all known, where the grid says "2 values". */
function labelsText(
  { values: keys = [] }: WjGridColumnFilter,
  known: readonly WjGridFilterValue[],
  intl: WjGridTextSource,
): string | undefined {
  const labels = keys.flatMap((key) => known.find((value) => value.key === key)?.label ?? []);
  return keys.length > 0 && labels.length === keys.length
    ? joinedText(labels, 'or', intl.texts())
    : undefined;
}

function groupChange(
  { groupBy: old = [] }: WjGridState,
  { groupBy = [] }: WjGridState,
  columns: StateColumns,
  { intl }: StateWording,
): readonly string[] {
  if (JSON.stringify(old) === JSON.stringify(groupBy)) {
    return [];
  }
  const texts = intl.texts();
  const headers = groupBy.map((id) => columns.headerOf(id));
  return [headers.length > 0 ? texts.rowsGroupedBy(headers) : texts.notGrouped];
}

function columnChanges(
  { visibility: old = {} }: WjGridState,
  { visibility = {} }: WjGridState,
  { columns, intl }: StateWording,
): readonly string[] {
  const texts = intl.texts();
  return columns
    .filter((column) => isHiddenByUser(column, old) !== isHiddenByUser(column, visibility))
    .map((column) =>
      isHiddenByUser(column, visibility)
        ? texts.columnHidden(column.header)
        : texts.columnShown(column.header),
    );
}
