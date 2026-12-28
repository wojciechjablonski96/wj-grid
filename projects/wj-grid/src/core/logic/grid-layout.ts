import type { WjGridLayout } from '../model/wj-grid-layout';

/**
 * The layout of a grid `widthRem` wide (#328, D2): cards below `cardBelowRem`, else a table. No
 * `cardBelowRem` means never cards, and an unmeasured grid (`Infinity`) is a table.
 */
export function layoutFor(widthRem: number, cardBelowRem: number | undefined): WjGridLayout {
  return cardBelowRem !== undefined && widthRem < cardBelowRem ? 'cards' : 'table';
}
