import type { WjGridColumnType } from '../model/wj-grid-column-base';
import type { WjGridFilterOperator } from '../model/wj-grid-filter';
import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the filters (#273), spread into the sets of wj-grid-texts.ts. */

type OperatorNames = Readonly<Record<WjGridFilterOperator, string>>;

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

const EN_OPERATORS: OperatorNames = {
  contains: 'contains',
  notContains: 'does not contain',
  startsWith: 'starts with',
  endsWith: 'ends with',
  equals: 'is',
  notEquals: 'is not',
  lessThan: 'less than',
  atMost: 'at most',
  greaterThan: 'more than',
  atLeast: 'at least',
  between: 'between',
  blank: 'is blank',
  notBlank: 'is not blank',
};

const EN_DATE_OPERATORS: OperatorNames = {
  ...EN_OPERATORS,
  lessThan: 'before',
  atMost: 'on or before',
  greaterThan: 'after',
  atLeast: 'on or after',
};

const IT_OPERATORS: OperatorNames = {
  contains: 'contiene',
  notContains: 'non contiene',
  startsWith: 'inizia con',
  endsWith: 'finisce con',
  equals: 'è',
  notEquals: 'non è',
  lessThan: 'minore di',
  atMost: 'al massimo',
  greaterThan: 'maggiore di',
  atLeast: 'almeno',
  between: 'compreso tra',
  blank: 'è vuoto',
  notBlank: 'non è vuoto',
};

const IT_DATE_OPERATORS: OperatorNames = {
  ...IT_OPERATORS,
  equals: 'è il',
  notEquals: 'non è il',
  lessThan: 'prima del',
  atMost: 'fino al',
  greaterThan: 'dopo il',
  atLeast: 'a partire dal',
};

function enOperator(operator: WjGridFilterOperator, type: WjGridColumnType): string {
  return (type === 'date' ? EN_DATE_OPERATORS : EN_OPERATORS)[operator];
}

function itOperator(operator: WjGridFilterOperator, type: WjGridColumnType): string {
  return (type === 'date' ? IT_DATE_OPERATORS : IT_OPERATORS)[operator];
}

/** "contains “ann”", "at least 16", "from 16 to 20", "is blank". */
function enCondition(
  operator: WjGridFilterOperator,
  type: WjGridColumnType,
  value: string,
  to: string,
): string {
  const name = enOperator(operator, type);
  if (operator === 'blank' || operator === 'notBlank') {
    return name;
  }
  if (operator === 'between') {
    return `from ${value} to ${to}`;
  }
  return type === 'text' ? `${name} “${value}”` : `${name} ${value}`;
}

/**
 * A day after words that end with an article: "dal 2 gen 2026", but "dall'1", "dall'8" and
 * "dall'11 gen 2026", whose numbers start with a vowel.
 */
function beforeDay(words: string, day: string): string {
  if (!/^(?:1|8|11)\b/.test(day)) {
    return `${words} ${day}`;
  }
  const elided = words.endsWith('il') ? `${words.slice(0, -2)}l'` : `${words}l'`;
  return `${elided}${day}`;
}

/** "contiene «ann»", "dal 2 gen 2026 al 30 giu 2026", "almeno 16", "da 16 a 20", "è vuoto". */
function itCondition(
  operator: WjGridFilterOperator,
  type: WjGridColumnType,
  value: string,
  to: string,
): string {
  const name = itOperator(operator, type);
  if (operator === 'blank' || operator === 'notBlank') {
    return name;
  }
  if (type === 'date') {
    return operator === 'between'
      ? `${beforeDay('dal', value)} ${beforeDay('al', to)}`
      : beforeDay(name, value);
  }
  if (operator === 'between') {
    return `da ${value} a ${to}`;
  }
  return type === 'text' ? `${name} «${value}»` : `${name} ${value}`;
}

/** "3 values", "1 value", "no value chosen". */
function enValues(count: number): string {
  if (count === 0) {
    return 'no value chosen';
  }
  return `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'value' : 'values'}`;
}

/** "3 valori", "1 valore", "nessun valore scelto". */
function itValues(count: number): string {
  if (count === 0) {
    return 'nessun valore scelto';
  }
  return `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'valore' : 'valori'}`;
}

/** "3 values found", "No value found". */
function enValuesFound(count: number): string {
  return count === 0 ? 'No value found' : `${enValues(count)} found`;
}

/** "3 valori trovati", "1 valore trovato", "Nessun valore trovato". */
function itValuesFound(count: number): string {
  if (count === 0) {
    return 'Nessun valore trovato';
  }
  return `${itValues(count)} ${IT_PLURAL.select(count) === 'one' ? 'trovato' : 'trovati'}`;
}

/** "12 of 200 rows", "200 rows". */
function enFilteredRows(count: number, total: number): string {
  const rows = EN_PLURAL.select(total) === 'one' ? 'row' : 'rows';
  const all = `${EN_NUMBER.format(total)} ${rows}`;
  return count === total ? all : `${EN_NUMBER.format(count)} of ${all}`;
}

/** "12 di 200 righe", "200 righe". */
function itFilteredRows(count: number, total: number): string {
  const rows = IT_PLURAL.select(total) === 'one' ? 'riga' : 'righe';
  const all = `${IT_NUMBER.format(total)} ${rows}`;
  return count === total ? all : `${IT_NUMBER.format(count)} di ${all}`;
}

/** "2 conditions have no effect", "1 condition has no effect". */
function enWithoutEffect(count: number): string {
  const words = EN_PLURAL.select(count) === 'one' ? 'condition has' : 'conditions have';
  return `${EN_NUMBER.format(count)} ${words} no effect`;
}

/** "2 condizioni non hanno effetto", "1 condizione non ha effetto". */
function itWithoutEffect(count: number): string {
  const words = IT_PLURAL.select(count) === 'one' ? 'condizione non ha' : 'condizioni non hanno';
  return `${IT_NUMBER.format(count)} ${words} effetto`;
}

const EN_FIELDS = {
  column: 'column',
  operator: 'operator',
  value: 'value',
  from: 'from',
  to: 'to',
} as const;
const IT_FIELDS = {
  column: 'colonna',
  operator: 'operatore',
  value: 'valore',
  from: 'da',
  to: 'a',
} as const;

export const EN_FILTER_TEXTS = {
  menuFilter: 'Filter…',
  menuRemoveFilter: 'Remove filter',
  menuClearFilters: 'Clear all filters',
  filterOperator: enOperator,
  filterCondition: enCondition,
  filterJoined: (conditions, join) => conditions.join(join === 'and' ? ' and ' : ' or '),
  filterValues: enValues,
  filterBoth: (conditions, values) => `${conditions}, and ${values}`,
  filtered: (filter) => `Filtered: ${filter}`,
  filteredBy: (filters) => `Filtered by ${filters.join('; ')}`,
  filterSet: (header, filter) => `${header}: ${filter}`,
  filterRemoved: (header) => `${header}: filter removed`,
  filtersRemoved: 'All filters removed',
  filteredRows: enFilteredRows,
  filterTitle: (header) => `Filter ${header}`,
  filterRowField: (header, operator) => `Filter ${header}, ${operator}`,
  filterNone: (header) => `${header}, no filter`,
  filterRowHint: 'Press Enter to edit, Escape to go back',
  filterAll: 'All',
  quickFilter: 'Search',
  quickFilterClear: 'Clear the search',
  quickFilterRemoved: 'Search removed',
  columnFiltersRemoved: 'Column filters removed',
  combinedFilterTitle: 'Filter by several columns',
  combinedFilterRemove: 'Remove',
  combinedFilterSet: 'Filter by several columns applied',
  combinedFilterRemoved: 'Filter by several columns removed',
  combinedFilterWithoutEffect: enWithoutEffect,
  combinedFilterNoEffect: 'has no effect',
  combinedFilterGroup: (parts, join) =>
    `${join === 'and' ? 'all of' : 'any of'} (${parts.join('; ')})`,
  combinedFilterGroupName: (position) => `Group ${position}`,
  combinedFilterField: (position, field) => `Condition ${position}, ${EN_FIELDS[field]}`,
  combinedFilterGroupJoin: (position) => `Group ${position}, rows match`,
  combinedFilterNoColumn: 'Choose a column',
  combinedFilterAddGroup: 'Add a group',
  combinedFilterAddTo: (kind, position) => `Add a ${kind} to group ${position}`,
  combinedFilterRemoveItem: (position) => `Remove condition ${position}`,
  combinedFilterRemoveGroup: (position) => `Remove group ${position}`,
  filterKind: 'Filter by',
  filterByCondition: 'Condition',
  filterByValue: 'Values',
  filterByBoth: 'Condition and values',
  filterSearch: 'Search the values',
  filterSelectAll: 'Select all',
  filterOnlyThese: 'Only these',
  filterBlank: '(blank)',
  filterValuesFound: enValuesFound,
  filterValuesShown: (shown, total) =>
    `${EN_NUMBER.format(shown)} of ${EN_NUMBER.format(total)} values: search to see the others`,
  filterNoValue: 'Choose at least one value',
  filterField: (position, field) => `Condition ${position}, ${EN_FIELDS[field]}`,
  filterFrom: 'From',
  filterTo: 'To',
  filterAnyValue: 'any value',
  filterJoin: 'Rows match',
  filterJoinAll: 'all conditions',
  filterJoinAny: 'any condition',
  filterAddCondition: 'Add a condition',
  filterRemoveCondition: (position) => `Remove condition ${position}`,
  filterMissing: 'Enter a value',
  filterInvalid: 'This value is not valid',
  filterApply: 'Apply',
  filterCancel: 'Cancel',
} satisfies Partial<WjGridTexts>;

export const IT_FILTER_TEXTS = {
  menuFilter: 'Filtra…',
  menuRemoveFilter: 'Togli il filtro',
  menuClearFilters: 'Togli tutti i filtri',
  filterOperator: itOperator,
  filterCondition: itCondition,
  filterJoined: (conditions, join) => conditions.join(join === 'and' ? ' e ' : ' o '),
  filterValues: itValues,
  filterBoth: (conditions, values) => `${conditions}, e ${values}`,
  filtered: (filter) => `Filtro: ${filter}`,
  filteredBy: (filters) => `Filtri: ${filters.join('; ')}`,
  filterSet: (header, filter) => `${header}: ${filter}`,
  filterRemoved: (header) => `${header}: filtro tolto`,
  filtersRemoved: 'Tutti i filtri tolti',
  filteredRows: itFilteredRows,
  filterTitle: (header) => `Filtra ${header}`,
  filterRowField: (header, operator) => `Filtra ${header}, ${operator}`,
  filterNone: (header) => `${header}, nessun filtro`,
  filterRowHint: 'Premi Invio per modificare, Esc per tornare indietro',
  filterAll: 'Tutti',
  quickFilter: 'Cerca',
  quickFilterClear: 'Cancella la ricerca',
  quickFilterRemoved: 'Ricerca tolta',
  columnFiltersRemoved: 'Filtri delle colonne tolti',
  combinedFilterTitle: 'Filtra per più colonne',
  combinedFilterRemove: 'Togli',
  combinedFilterSet: 'Filtro per più colonne applicato',
  combinedFilterRemoved: 'Filtro per più colonne tolto',
  combinedFilterWithoutEffect: itWithoutEffect,
  combinedFilterNoEffect: 'non ha effetto',
  combinedFilterGroup: (parts, join) =>
    `${join === 'and' ? 'tutte' : 'almeno una'} (${parts.join('; ')})`,
  combinedFilterGroupName: (position) => `Gruppo ${position}`,
  combinedFilterField: (position, field) => `Condizione ${position}, ${IT_FIELDS[field]}`,
  combinedFilterGroupJoin: (position) => `Gruppo ${position}, le righe soddisfano`,
  combinedFilterNoColumn: 'Scegli una colonna',
  combinedFilterAddGroup: 'Aggiungi un gruppo',
  combinedFilterAddTo: (kind, position) =>
    `Aggiungi ${kind === 'group' ? 'un gruppo' : 'una condizione'} al gruppo ${position}`,
  combinedFilterRemoveItem: (position) => `Togli la condizione ${position}`,
  combinedFilterRemoveGroup: (position) => `Togli il gruppo ${position}`,
  filterKind: 'Filtra per',
  filterByCondition: 'Condizione',
  filterByValue: 'Valori',
  filterByBoth: 'Condizione e valori',
  filterSearch: 'Cerca tra i valori',
  filterSelectAll: 'Seleziona tutto',
  filterOnlyThese: 'Solo questi',
  filterBlank: '(vuoto)',
  filterValuesFound: itValuesFound,
  filterValuesShown: (shown, total) =>
    `${IT_NUMBER.format(shown)} di ${IT_NUMBER.format(total)} valori: cerca per vedere gli altri`,
  filterNoValue: 'Scegli almeno un valore',
  filterField: (position, field) => `Condizione ${position}, ${IT_FIELDS[field]}`,
  filterFrom: 'Da',
  filterTo: 'A',
  filterAnyValue: 'qualsiasi valore',
  filterJoin: 'Le righe soddisfano',
  filterJoinAll: 'tutte le condizioni',
  filterJoinAny: 'almeno una condizione',
  filterAddCondition: 'Aggiungi una condizione',
  filterRemoveCondition: (position) => `Togli la condizione ${position}`,
  filterMissing: 'Inserisci un valore',
  filterInvalid: 'Questo valore non è valido',
  filterApply: 'Applica',
  filterCancel: 'Annulla',
} satisfies Partial<WjGridTexts>;
