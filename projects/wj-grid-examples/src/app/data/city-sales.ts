/** What the shops of a city sell, month by month. */
export interface CitySales {
  readonly city: string;
  /** Thousands of euro in each of {@link MONTHS}; `null` for a month in which they were closed. */
  readonly sales: readonly (number | null)[];
}

export const MONTHS: readonly string[] = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

export const CITY_SALES: readonly CitySales[] = [
  { city: 'Bergen', sales: [38, 35, 41, 46, 58, 71] },
  { city: 'Lyon', sales: [52, 49, 55, 53, 57, 60] },
  { city: 'Porto', sales: [24, 27, null, 33, 45, 62] },
  { city: 'Turin', sales: [61, 58, 54, 47, 42, 36] },
];
