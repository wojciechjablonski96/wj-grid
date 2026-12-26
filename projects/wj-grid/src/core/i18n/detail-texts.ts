import type { WjGridTexts } from './wj-grid-texts';

/* The texts of the details of rows (#287), spread into the sets of wj-grid-texts.ts. */

type DetailTexts = Pick<WjGridTexts, 'rowDetail' | 'rowDetailOpened' | 'rowDetailClosed'>;

export const EN_DETAIL_TEXTS: DetailTexts = {
  rowDetail: (name) => (name ? `Details of ${name}` : 'Details'),
  rowDetailOpened: (name) => (name ? `Details of ${name} open` : 'Details open'),
  rowDetailClosed: (name) => (name ? `Details of ${name} closed` : 'Details closed'),
};

export const IT_DETAIL_TEXTS: DetailTexts = {
  rowDetail: (name) => (name ? `Dettagli di ${name}` : 'Dettagli'),
  rowDetailOpened: (name) => (name ? `Dettagli di ${name} aperti` : 'Dettagli aperti'),
  rowDetailClosed: (name) => (name ? `Dettagli di ${name} chiusi` : 'Dettagli chiusi'),
};
