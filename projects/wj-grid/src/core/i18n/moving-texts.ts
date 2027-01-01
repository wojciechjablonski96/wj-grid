import { EN_NUMBER, EN_PLURAL, IT_NUMBER, IT_PLURAL } from './locale-formats';
import type { WjGridTexts } from './wj-grid-texts';

/* The texts of rows the user moves (#289), spread into the sets of wj-grid-texts.ts. */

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

/** Where the position counts: a group by its label, or a row of a tree, which may have no name. */
function enWithin(label: string | null): string {
  if (label === null) {
    return '';
  }
  return label ? ` in ${label}` : ' under a row';
}

function itWithin(label: string | null): string {
  if (label === null) {
    return '';
  }
  return label ? ` in ${label}` : ' sotto una riga';
}

function enPosition(position: number, total: number | null, group: string | null): string {
  const of = total === null ? '' : ` of ${EN_NUMBER.format(total)}`;
  return `position ${EN_NUMBER.format(position)}${of}${enWithin(group)}`;
}

function itPosition(position: number, total: number | null, group: string | null): string {
  const of = total === null ? '' : ` di ${IT_NUMBER.format(total)}`;
  return `posizione ${IT_NUMBER.format(position)}${of}${itWithin(group)}`;
}

/** ": Rossi" at the end of a sentence, nothing for a row without a name. */
const itAfter = (name: string): string => (name ? `: ${name}` : '');

export const EN_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Move row',
  rowHandle: (name) => `Move ${name}`.trim(),
  rowsToMove: (count) =>
    `${EN_NUMBER.format(count)} ${EN_PLURAL.select(count) === 'one' ? 'row' : 'rows'}`,
  rowMoveStarted: (name, position, total, group) =>
    `Moving ${name || 'the row'}, ${enPosition(position, total, group)}. Arrows to move, Enter to confirm, Escape to cancel`,
  rowPosition: enPosition,
  rowsMoved: (name) => `${name || 'Row'} moved`,
  rowMoveCancelled: (name) => `${name || 'Row'} not moved`,
  rowMoveOrdered: 'Remove the sort to move rows',
  menuMoveRowTo: (label) => `Move to ${label}`,
  rowsMovedTo: (name, label) => `${name || 'Row'} moved to ${label}`,
};

export const IT_MOVING_TEXTS: MovingTexts = {
  menuMoveRow: 'Sposta riga',
  rowHandle: (name) => `Sposta ${name}`.trim(),
  rowsToMove: (count) =>
    `${IT_NUMBER.format(count)} ${IT_PLURAL.select(count) === 'one' ? 'riga' : 'righe'}`,
  rowMoveStarted: (name, position, total, group) =>
    `Spostamento ${name ? `di ${name}` : 'della riga'}, ${itPosition(position, total, group)}. Frecce per spostare, Invio per confermare, Esc per annullare`,
  rowPosition: itPosition,
  rowsMoved: (name) => `Spostamento eseguito${itAfter(name)}`,
  rowMoveCancelled: (name) => `Spostamento annullato${itAfter(name)}`,
  rowMoveOrdered: "Togli l'ordinamento per spostare le righe",
  menuMoveRowTo: (label) => `Sposta in ${label}`,
  rowsMovedTo: (name, label) => `Spostamento in ${label} eseguito${itAfter(name)}`,
};
