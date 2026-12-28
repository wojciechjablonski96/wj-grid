import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows in groups (#285), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type GroupingTexts = Pick<
  WjGridTexts,
  | 'groupBy'
  | 'notGrouped'
  | 'rowsGroupedBy'
  | 'menuGroupBy'
  | 'menuStopGroupingBy'
  | 'menuStopGrouping'
  | 'rowGroupBlank'
  | 'rowGroupLabel'
  | 'rowGroupFooter'
  | 'rowGroupOpened'
  | 'rowGroupClosed'
  | 'selectRowGroup'
  | 'showMoreOfGroup'
  | 'moreGroupsLoading'
  | 'moreGroupsFailed'
  | 'groupsLoaded'
>;

export const EN_GROUPING_TEXTS: GroupingTexts = {
  groupBy: 'Group by',
  notGrouped: 'Not grouped',
  rowsGroupedBy: (headers) => `Grouped by ${headers.join(', then by ')}`,
  menuGroupBy: (header) => `Group by ${header}`,
  menuStopGroupingBy: (header) => `Stop grouping by ${header}`,
  menuStopGrouping: 'Stop grouping',
  rowGroupBlank: 'Blank',
  rowGroupLabel: (value, count) => `${value} (${EN_NUMBER.format(count)})`,
  rowGroupFooter: (value) => `Total of ${value}`,
  rowGroupOpened: (value, count) =>
    `${value} open, ${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`,
  rowGroupClosed: (value) => `${value} closed`,
  selectRowGroup: (value) => `Select the rows of ${value}`,
  showMoreOfGroup: 'Show more',
  moreGroupsLoading: 'Loading more groups',
  moreGroupsFailed: 'More groups could not be loaded',
  groupsLoaded: (count, total) =>
    total === null
      ? `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'group' : 'groups'} loaded`
      : `${EN_NUMBER.format(count)} of ${EN_NUMBER.format(total)} groups loaded`,
};

export const IT_GROUPING_TEXTS: GroupingTexts = {
  groupBy: 'Raggruppa per',
  notGrouped: 'Nessun gruppo',
  rowsGroupedBy: (headers) => `Raggruppamento per ${headers.join(', poi per ')}`,
  menuGroupBy: (header) => `Raggruppa per ${header}`,
  menuStopGroupingBy: (header) => `Non raggruppare più per ${header}`,
  menuStopGrouping: 'Non raggruppare più',
  rowGroupBlank: 'Senza valore',
  rowGroupLabel: (value, count) => `${value} (${IT_NUMBER.format(count)})`,
  rowGroupFooter: (value) => `Totale di ${value}`,
  rowGroupOpened: (value, count) =>
    `${value}: gruppo aperto, ${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`,
  rowGroupClosed: (value) => `${value}: gruppo chiuso`,
  selectRowGroup: (value) => `Seleziona le righe di ${value}`,
  showMoreOfGroup: 'Mostra altro',
  moreGroupsLoading: 'Caricamento di altri gruppi',
  moreGroupsFailed: 'Impossibile caricare altri gruppi',
  groupsLoaded: (count, total) =>
    total === null
      ? `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'gruppo caricato' : 'gruppi caricati'}`
      : `${IT_NUMBER.format(count)} gruppi caricati su ${IT_NUMBER.format(total)}`,
};
