import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows the user moves (#289), spread into the sets of wj-grid-texts.ts. */

const EN_PLURAL = new Intl.PluralRules('en');
const IT_PLURAL = new Intl.PluralRules('it');
const EN_NUMBER = new Intl.NumberFormat('en');
const IT_NUMBER = new Intl.NumberFormat('it');

type MovingTexts = Pick<
  WjGridTexts,
  | 'menuMoveRow'
  | 'rowHandle'
  | 'rowsToMove'
  | 'rowMoveStarted'
  | 'rowPosition'
  | 'rowsMoved'
  | 'rowMoveCancelled'
  | 'rowMoveOrdered'
>;

function enPosition(position: number, total: number | null): string {
  const of = total === null ? '' : ` of ${EN_NUMBER.format(total)}`;
  return `position ${EN_NUMBER.format(position)}${of}`;
}

function itPosition(position: number, total: number | null): string {
  const of = total === null ? '' : ` di ${IT_NUMBER.format(total)}`;
  return `posizione ${IT_NUMBER.format(position)}${of}`;
}

export const EN_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Move row',
  rowHandle: (name) => `Move ${name}`.trim(),
  rowsToMove: (count) =>
    `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`,
  rowMoveStarted: (name, position, total) =>
    `Moving ${name}, ${enPosition(position, total)}. Arrows to move, Enter to confirm, Escape to cancel`,
  rowPosition: enPosition,
  rowsMoved: (name) => `${name} moved`.trim(),
  rowMoveCancelled: (name) => `${name} not moved`.trim(),
  rowMoveOrdered: 'Remove the sort and the groups to move rows',
};

export const IT_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Sposta riga',
  rowHandle: (name) => `Sposta ${name}`.trim(),
  rowsToMove: (count) =>
    `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`,
  rowMoveStarted: (name, position, total) =>
    `Spostamento di ${name}, ${itPosition(position, total)}. Frecce per spostare, Invio per confermare, Esc per annullare`,
  rowPosition: itPosition,
  rowsMoved: (name) => `Spostamento eseguito: ${name}`,
  rowMoveCancelled: (name) => `Spostamento annullato: ${name}`,
  rowMoveOrdered: "Togli l'ordinamento e i gruppi per spostare le righe",
};
