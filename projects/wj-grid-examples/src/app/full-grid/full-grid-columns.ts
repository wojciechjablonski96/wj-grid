import { TemplateRef } from '@angular/core';
import {
  WjGridCellContext,
  WjGridColumn,
  WjGridColumnGroup,
} from '@wojciechjablonski/grid-angular';

import { amount } from '../data/amount';
import { CATEGORIES, QUARTERS, REGIONS, Sale, STATES } from '../data/sales';

/** What the columns need from the example. */
export interface FullGridOptions {
  readonly state: TemplateRef<WjGridCellContext<Sale>>;
  readonly trend: TemplateRef<WjGridCellContext<Sale>>;
  /** The trend in words, for the files and a copy. */
  readonly trendText: (value: unknown) => string;
  readonly movesRows: boolean;
  readonly isPivot: boolean;
}

export const COLUMN_GROUPS: readonly WjGridColumnGroup[] = [{ id: 'sales', header: 'Sales' }];

/** The kinds of column: what the columns of a kind have in common. */
const DATA = { sortable: true, filterable: true, resizable: true } as const;
const FACT = { ...DATA, hideable: true, editable: true, minWidth: 8 } as const;
const GROUP = { ...FACT, groupable: true } as const;
const NUMBER = { ...FACT, type: 'number', columnGroup: 'sales', minWidth: 6.75 } as const;
const PINNED = { pinned: 'start', width: 3 } as const;

const MOVE: WjGridColumn<Sale> = { ...PINNED, id: 'move', header: 'Move', rowHandle: true };

/** So wide that no header breaks inside a word, and that all fit in the first page of the site. */
export const fullGridColumns = (options: FullGridOptions): readonly WjGridColumn<Sale>[] => [
  ...(options.movesRows ? [MOVE] : []),
  { ...PINNED, id: 'number', header: 'Row number', rowNumber: true },
  { ...PINNED, id: 'pick', header: 'Select', rowSelector: true },
  {
    ...DATA,
    id: 'product',
    header: 'Product',
    field: 'product',
    rowHeader: true,
    pinned: 'start',
    minWidth: 10,
  },
  {
    ...GROUP,
    id: 'region',
    header: 'Region',
    field: 'region',
    editor: oneOf(REGIONS),
    // The groups of a pivot are named here, with their number of rows.
    minWidth: options.isPivot ? 10 : 7.5,
  },
  {
    ...GROUP,
    id: 'category',
    header: 'Category',
    field: 'category',
    editor: oneOf(CATEGORIES),
    visible: false,
  },
  {
    ...GROUP,
    id: 'quarter',
    header: 'Quarter',
    field: 'quarter',
    editor: oneOf(QUARTERS),
    visible: false,
  },
  {
    ...FACT,
    id: 'state',
    header: 'State',
    field: 'state',
    editor: oneOf(STATES),
    cell: options.state,
    minWidth: 6.75,
  },
  {
    id: 'trend',
    header: 'Trend',
    field: 'trend',
    format: options.trendText,
    cell: options.trend,
    hideable: true,
    resizable: true,
    minWidth: 5.75,
  },
  {
    ...NUMBER,
    id: 'units',
    header: 'Units',
    field: 'units',
    aggregate: 'sum',
    validate: notNegative,
  },
  {
    ...NUMBER,
    id: 'price',
    header: 'Price',
    field: 'price',
    format: amount,
    parse: amountIn,
    validate: notNegative,
  },
  {
    ...NUMBER,
    id: 'revenue',
    header: 'Revenue',
    field: 'revenue',
    format: amount,
    formulas: true,
    aggregate: 'sum',
    aggregateFormat: amount,
    minWidth: 8.25,
  },
];

function oneOf(values: readonly string[]): {
  options: readonly { value: string; label: string }[];
} {
  return { options: values.map((value) => ({ value, label: value })) };
}

/** An emptied cell has no number. */
function notNegative(value: unknown): string | null {
  return typeof value === 'number' && value >= 0 ? null : 'Zero or more';
}

/** The number in a pasted text such as `€1,250`. */
function amountIn(text: string): number | undefined {
  const digits = text.replace(/[€,\s]/g, '');
  return digits === '' || Number.isNaN(Number(digits)) ? undefined : Number(digits);
}
