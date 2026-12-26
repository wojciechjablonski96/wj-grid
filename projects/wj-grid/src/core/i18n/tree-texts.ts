import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows in a tree (#286), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type TreeTexts = Pick<
  WjGridTexts,
  'rowTreeOpen' | 'rowTreeClose' | 'rowTreeOpened' | 'rowTreeClosed' | 'rowTreeNoMatch'
>;

export const EN_TREE_TEXTS: TreeTexts = {
  rowTreeOpen: (name) => `Open ${name}`.trim(),
  rowTreeClose: (name) => `Close ${name}`.trim(),
  rowTreeOpened: (name, count) =>
    `${name} open, ${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`.trim(),
  rowTreeClosed: (name) => `${name} closed`.trim(),
  rowTreeNoMatch: 'not a match',
};

export const IT_TREE_TEXTS: TreeTexts = {
  rowTreeOpen: (name) => `Apri ${name}`.trim(),
  rowTreeClose: (name) => `Chiudi ${name}`.trim(),
  rowTreeOpened: (name, count) =>
    `${name}: riga aperta, ${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`,
  rowTreeClosed: (name) => `${name}: riga chiusa`,
  rowTreeNoMatch: 'non corrisponde',
};
