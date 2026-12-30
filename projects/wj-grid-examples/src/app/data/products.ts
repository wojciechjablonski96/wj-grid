/** What an invented shop sells. */
export interface Product {
  readonly id: number;
  readonly name: string;
  readonly category: string;
  /** What the shop pays, in euro. */
  readonly cost: number;
  /** What a customer pays, in euro. */
  readonly price: number;
  /** How many there are. */
  readonly stock: number;
  /** The day the shop began to sell it, as `YYYY-MM-DD`. */
  readonly added: string;
}

export const CATEGORIES = ['Light', 'Seat', 'Table'] as const;

/** Fewer than these are a low stock. */
export const LOW_STOCK = 5;

export const PRODUCTS: readonly Product[] = [
  product(1, 'Ash desk lamp', 'Light', { cost: 24, price: 45, stock: 18, added: '2025-03-10' }),
  product(2, 'Birch stool', 'Seat', { cost: 31, price: 58, stock: 4, added: '2024-11-04' }),
  product(3, 'Clay mug', 'Table', { cost: 4, price: 12, stock: 72, added: '2025-06-16' }),
  product(4, 'Felt cushion', 'Seat', { cost: 9, price: 19, stock: 0, added: '2025-09-01' }),
  product(5, 'Linen runner', 'Table', { cost: 16, price: 14, stock: 25, added: '2024-05-20' }),
  product(6, 'Oak bench', 'Seat', { cost: 96, price: 180, stock: 7, added: '2026-01-12' }),
  product(7, 'Paper lantern', 'Light', { cost: 6, price: 16, stock: 40, added: '2025-10-27' }),
  product(8, 'Tin candle cup', 'Light', { cost: 3, price: 8, stock: 2, added: '2026-02-23' }),
];

function product(
  id: number,
  name: string,
  category: (typeof CATEGORIES)[number],
  rest: Pick<Product, 'cost' | 'price' | 'stock' | 'added'>,
): Product {
  return { id, name, category, ...rest };
}
