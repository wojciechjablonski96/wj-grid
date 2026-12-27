import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the status bar and of the side panel (#292), spread into the sets of wj-grid-texts.ts. */

type CompanionTexts = Pick<
  WjGridTexts,
  | 'statusBar'
  | 'statusCount'
  | 'statusSum'
  | 'statusAverage'
  | 'statusMin'
  | 'statusMax'
  | 'sidePanel'
  | 'panelFilters'
  | 'panelNoFilter'
  | 'panelRemoveFilter'
>;

export const EN_COMPANION_TEXTS: CompanionTexts = {
  statusBar: 'Status of the grid',
  statusCount: (count) => `Count: ${count}`,
  statusSum: (sum) => `Sum: ${sum}`,
  statusAverage: (average) => `Average: ${average}`,
  statusMin: (min) => `Min: ${min}`,
  statusMax: (max) => `Max: ${max}`,
  sidePanel: 'Columns and filters',
  panelFilters: 'Filters',
  panelNoFilter: 'No filter',
  panelRemoveFilter: (header) => `Remove the filter of ${header}`,
};

export const IT_COMPANION_TEXTS: CompanionTexts = {
  statusBar: 'Stato della griglia',
  statusCount: (count) => `Conteggio: ${count}`,
  statusSum: (sum) => `Somma: ${sum}`,
  statusAverage: (average) => `Media: ${average}`,
  statusMin: (min) => `Min: ${min}`,
  statusMax: (max) => `Max: ${max}`,
  sidePanel: 'Colonne e filtri',
  panelFilters: 'Filtri',
  panelNoFilter: 'Nessun filtro',
  panelRemoveFilter: (header) => `Rimuovi il filtro di ${header}`,
};
