import type { WjGridTexts } from './wj-grid-texts';

/* The texts of a cell edited by searching a list (#786), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type EditorTexts = Pick<
  WjGridTexts,
  'optionsFound' | 'noOptions' | 'notAnOption' | 'optionsLoading' | 'optionsFailed'
>;

export const EN_EDITOR_TEXTS: EditorTexts = {
  optionsFound: (count) =>
    `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'option' : 'options'} found`,
  noOptions: 'No options',
  notAnOption: 'Choose one of the options',
  optionsLoading: 'The options are loading',
  optionsFailed: 'The options did not load',
};

export const IT_EDITOR_TEXTS: EditorTexts = {
  optionsFound: (count) =>
    `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'opzione trovata' : 'opzioni trovate'}`,
  noOptions: 'Nessuna opzione',
  notAnOption: 'Scegli una delle opzioni',
  optionsLoading: 'Caricamento delle opzioni',
  optionsFailed: 'Impossibile caricare le opzioni',
};
