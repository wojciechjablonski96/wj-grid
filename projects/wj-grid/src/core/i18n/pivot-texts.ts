import type { WjGridAggregateName } from '../model/wj-grid-aggregate';
import { EN_NUMBER, IT_NUMBER } from './locale-formats';

/** The words of a pivot (#888). */
export interface WjGridPivotTexts {
  /** The last row, and the columns with the total of a row. */
  readonly total: string;
  /** What the cells count when no value is chosen. */
  readonly rows: string;
  /** A value with a total of its own, such as "Sum of Hours". */
  readonly valueOf: (aggregate: WjGridAggregateName, header: string) => string;
  /** There are more columns than `most`: only the totals are shown. */
  readonly tooManyColumns: (count: number, most: number) => string;
}

/** The English words of a pivot. */
export const WJ_GRID_PIVOT_EN: WjGridPivotTexts = {
  total: 'Total',
  rows: 'Rows',
  valueOf: (aggregate, header) =>
    `${{ sum: 'Sum', average: 'Average', min: 'Minimum', max: 'Maximum', count: 'Count' }[aggregate]} of ${header}`,
  tooManyColumns: (count, most) =>
    `${EN_NUMBER.format(count)} columns are too many: at most ${EN_NUMBER.format(most)} are shown. ` +
    'Choose another field, or filter the rows.',
};

/** The Italian words of a pivot. */
export const WJ_GRID_PIVOT_IT: WjGridPivotTexts = {
  total: 'Totale',
  rows: 'Righe',
  valueOf: (aggregate, header) =>
    `${{ sum: 'Somma', average: 'Media', min: 'Minimo', max: 'Massimo', count: 'Conteggio' }[aggregate]} di ${header}`,
  tooManyColumns: (count, most) =>
    `${IT_NUMBER.format(count)} colonne sono troppe: se ne mostrano al massimo ${IT_NUMBER.format(most)}. ` +
    'Scegli un altro campo, o filtra le righe.',
};
