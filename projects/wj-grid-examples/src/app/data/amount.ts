/** An amount in euro, as `€1,250`; nothing for what is no number, such as an emptied cell. */
export function amount(value: unknown): string {
  return typeof value === 'number'
    ? value.toLocaleString('en-US', {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      })
    : '';
}

/** A whole number of percents, as `84%`. */
export const percent = (value: unknown): string => `${value}%`;
