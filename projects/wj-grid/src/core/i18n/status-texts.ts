import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the status bar (#292), spread into the sets of wj-grid-texts.ts. */

type StatusTexts = Pick<
  WjGridTexts,
  'statusBar' | 'statusCount' | 'statusSum' | 'statusAverage' | 'statusMin' | 'statusMax'
>;

export const EN_STATUS_TEXTS: StatusTexts = {
  statusBar: 'Status of the grid',
  statusCount: (count) => `Count: ${count}`,
  statusSum: (sum) => `Sum: ${sum}`,
  statusAverage: (average) => `Average: ${average}`,
  statusMin: (min) => `Min: ${min}`,
  statusMax: (max) => `Max: ${max}`,
};

export const IT_STATUS_TEXTS: StatusTexts = {
  statusBar: 'Stato della griglia',
  statusCount: (count) => `Conteggio: ${count}`,
  statusSum: (sum) => `Somma: ${sum}`,
  statusAverage: (average) => `Media: ${average}`,
  statusMin: (min) => `Min: ${min}`,
  statusMax: (max) => `Max: ${max}`,
};
