import { type WritableSignal, signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import type { NamedColumn } from '../../core/logic/expression-notation';
import type { SheetSide } from './sheet-source';

/** A row of the tests; `amount` can have formulas. */
export interface Line {
  readonly id: number;
  readonly amount: Date | number | string | null;
  readonly name?: string;
}

export const AMOUNT: WjGridColumn<Line> = {
  id: 'amount',
  header: 'Amount',
  field: 'amount',
  type: 'number',
  formulas: true,
};
export const NAME: WjGridColumn<Line> = { id: 'name', header: 'Name', field: 'name' };
export const RATE: WjGridColumn<Line> = {
  id: 'rate',
  header: 'Rate',
  type: 'number',
  value: () => 3,
};

export interface GivenSide {
  readonly columns?: readonly WjGridColumn<Line>[];
  readonly calculated?: readonly NamedColumn[];
  readonly set?: typeof WJ_GRID_EN;
  readonly hasRowId?: boolean;
}

/** What a grid with these rows gives the formulas. */
export function sheetSide(
  rows: WritableSignal<readonly Line[]>,
  { columns = [AMOUNT, NAME, RATE], calculated = [], set = WJ_GRID_EN, hasRowId }: GivenSide = {},
): SheetSide {
  return {
    appColumns: signal(columns as readonly WjGridColumn<unknown>[]),
    calculated: signal(calculated),
    rows,
    rowId: signal(hasRowId === false ? null : (row) => (row as Line).id),
    intl: { locale: signal(set.locale), texts: signal(set.texts) },
  };
}

export const line = (id: number, amount: Line['amount'], name?: string): Line => ({
  id,
  amount,
  name,
});
