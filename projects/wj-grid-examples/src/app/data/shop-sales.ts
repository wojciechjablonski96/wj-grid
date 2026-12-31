/** What the shops of an invented town sell, month by month. */
export interface ShopSales {
  readonly id: number;
  readonly shop: string;
  /** Thousands of euro in each month of the year; `null` for a month in which it was closed. */
  readonly sales: readonly (number | null)[];
}

/** The end of a scale that is good for every shop. */
export const HIGHEST_SALES = 60;

export const SHOP_SALES: readonly ShopSales[] = [
  { id: 1, shop: 'Station', sales: [41, 43, 42, 46, 48, 47, 51, 38, 49, 53, 55, 60] },
  { id: 2, shop: 'Harbour', sales: [8, 9, 12, 17, 25, 34, 42, 45, 29, 16, 10, 9] },
  { id: 3, shop: 'Old town', sales: [22, 21, 24, null, null, 26, 29, 31, 30, 28, 33, 37] },
  { id: 4, shop: 'Market', sales: [34, 33, 31, 30, 31, 28, 27, 24, 25, 22, 21, 19] },
  { id: 5, shop: 'Airport', sales: [] },
];
