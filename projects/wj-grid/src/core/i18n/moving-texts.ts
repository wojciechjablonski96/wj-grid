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
  | 'menuMoveRowTo'
  | 'rowsMovedTo'
>;

function enPosition(position: number, total: number | null, group: string | null): string {
  const inGroup = group === null ? '' : ` in ${group}`;
  const of = total === null ? '' : ` of ${EN_NUMBER.format(total)}`;
  return `position ${EN_NUMBER.format(position)}${of}${inGroup}`;
}

function itPosition(position: number, total: number | null, group: string | null): string {
  const inGroup = group === null ? '' : ` in ${group}`;
  const of = total === null ? '' : ` di ${IT_NUMBER.format(total)}`;
  return `posizione ${IT_NUMBER.format(position)}${of}${inGroup}`;
}

export const EN_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Move row',
  rowHandle: (name) => `Move ${name}`.trim(),
  rowsToMove: (count) =>
    `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`,
  rowMoveStarted: (name, position, total, group) =>
    `Moving ${name}, ${enPosition(position, total, group)}. Arrows to move, Enter to confirm, Escape to cancel`,
  rowPosition: enPosition,
  rowsMoved: (name) => `${name} moved`.trim(),
  rowMoveCancelled: (name) => `${name} not moved`.trim(),
  rowMoveOrdered: 'Remove the sort to move rows',
  menuMoveRowTo: (label) => `Move to ${label}`,
  rowsMovedTo: (name, label) => `${name} moved to ${label}`.trim(),
};

export const IT_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Sposta riga',
  rowHandle: (name) => `Sposta ${name}`.trim(),
  rowsToMove: (count) =>
    `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`,
  rowMoveStarted: (name, position, total, group) =>
    `Spostamento di ${name}, ${itPosition(position, total, group)}. Frecce per spostare, Invio per confermare, Esc per annullare`,
  rowPosition: itPosition,
  rowsMoved: (name) => `Spostamento eseguito: ${name}`,
  rowMoveCancelled: (name) => `Spostamento annullato: ${name}`,
  rowMoveOrdered: "Togli l'ordinamento per spostare le righe",
  menuMoveRowTo: (label) => `Sposta in ${label}`,
  rowsMovedTo: (name, label) => `Spostamento in ${label} eseguito: ${name}`,
};
