import { WJ_GRID_EN, type WjGridTextSet } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { WjGridStateSchema, WjGridStateSchemaOptions } from '../model/wj-grid-state-schema';
import { wjGridStateSchema } from './state-schema';

/** A row of the specs of the schema (#894). */
export interface Order {
  readonly customer: string | null;
  readonly status: string;
  readonly total: number;
  readonly placed: string;
  readonly paid: boolean;
}

export const STATUSES = [
  { key: 'open', label: 'Open' },
  { key: 'late', label: 'Late' },
  { key: 'closed', label: 'Closed' },
];

/** A column of each type, one that nobody can change and one of checkboxes. */
export const ORDER_COLUMNS: readonly WjGridColumnBase<Order>[] = [
  {
    id: 'pick',
    header: 'Pick',
    rowSelector: true,
    sortable: true,
    filterable: true,
    hideable: true,
  },
  {
    id: 'customer',
    header: 'Customer',
    field: 'customer',
    sortable: true,
    filterable: true,
    groupable: true,
  },
  {
    id: 'status',
    header: 'Status',
    field: 'status',
    sortable: true,
    filterable: true,
    groupable: true,
    hideable: true,
  },
  {
    id: 'total',
    header: 'Total',
    field: 'total',
    type: 'number',
    sortable: true,
    filterable: true,
    hideable: true,
  },
  {
    id: 'placed',
    header: 'Placed',
    field: 'placed',
    type: 'date',
    sortable: true,
    filterable: true,
    hideable: true,
    visible: false,
  },
  {
    id: 'paid',
    header: 'Paid',
    field: 'paid',
    type: 'boolean',
    filterable: true,
    hideable: true,
  },
  { id: 'internal', header: 'Internal' },
];

/** The schema of the orders, with the statuses as the values the model may know. */
export function orderSchema(
  options: WjGridStateSchemaOptions = {},
  { texts, locale }: WjGridTextSet = WJ_GRID_EN,
): WjGridStateSchema {
  return wjGridStateSchema(
    ORDER_COLUMNS,
    { texts: () => texts, locale: () => locale },
    { values: { status: STATUSES }, ...options },
  );
}
