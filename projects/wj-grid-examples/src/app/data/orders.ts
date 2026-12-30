/** Something a customer asked for. */
export interface Order {
  readonly id: number;
  readonly customer: string;
  readonly city: string;
  readonly status: string;
  /** A day, as `YYYY-MM-DD`. */
  readonly placed: string;
  readonly items: number;
}

export const CITIES = ['Bergen', 'Lyon', 'Porto', 'Turin'] as const;

export const STATUSES = ['New', 'Packed', 'Sent'] as const;
const CUSTOMERS = ['Alder', 'Birch', 'Cedar', 'Elm', 'Hazel', 'Linden', 'Maple'];
const FIRST_DAY = Date.UTC(2026, 0, 5);
const DAY = 24 * 60 * 60 * 1000;

/** Made up from its number, so an order is the same each time. */
export const orderOf = (id: number): Order => ({
  id,
  customer: `${CUSTOMERS[id % CUSTOMERS.length]} ${id}`,
  city: CITIES[(id * 5) % CITIES.length],
  status: STATUSES[id % STATUSES.length],
  placed: new Date(FIRST_DAY + (id % 300) * DAY).toISOString().slice(0, 10),
  items: ((id * 7) % 60) + 1,
});

export const ordersOf = (count: number): readonly Order[] =>
  Array.from({ length: count }, (_, index) => orderOf(index + 1));
