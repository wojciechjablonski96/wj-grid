/** What an invented company sold of one product, in one region and one quarter. */
export interface Sale {
  readonly id: number;
  readonly product: string;
  readonly region: string;
  readonly category: string;
  readonly quarter: string;
  readonly state: string;
  /** The units sold in each month of last year, not only in this quarter. */
  readonly trend: readonly number[];
  readonly units: number;
  /** In euro. */
  readonly price: number;
  /** A formula, or the number that somebody wrote over it. */
  readonly revenue: number | string;
}

/** In the order of their names, as the groups of a grid are. */
export const REGIONS = ['Alps', 'Baltic', 'Benelux', 'Iberia', 'Nordics', 'Rhineland'] as const;
export const CATEGORIES = ['Camping', 'Cycling', 'Hiking', 'Winter'] as const;
export const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
export const STATES = ['Open', 'Paid', 'Late'] as const;

/** Whether a state is good or bad, for its colour. */
export function toneOf(state: string): 'good' | 'bad' | null {
  if (state === 'Paid') {
    return 'good';
  }
  return state === 'Late' ? 'bad' : null;
}

type Product = readonly [name: string, category: (typeof CATEGORIES)[number], price: number];

const PRODUCTS: readonly Product[] = [
  ['Trail boots', 'Hiking', 129],
  ['Two-person tent', 'Camping', 249],
  ['Bike helmet', 'Cycling', 64.5],
  ['Snowshoes', 'Winter', 159],
  ['Rain jacket', 'Hiking', 98],
  ['Camp stove', 'Camping', 45.9],
  ['Bike lights', 'Cycling', 32],
  ['Ski goggles', 'Winter', 79],
  ['Walking poles', 'Hiking', 54],
  ['Sleeping bag', 'Camping', 119],
  ['Repair kit', 'Cycling', 18.5],
  ['Wool hat', 'Winter', 24],
  ['Day pack', 'Hiking', 72],
  ['Head torch', 'Camping', 38],
  ['Pannier bags', 'Cycling', 88],
  ['Warm gloves', 'Winter', 42],
  ['Water bottle', 'Hiking', 16],
  ['Folding chair', 'Camping', 35],
  ['Floor pump', 'Cycling', 47],
  ['Sledge', 'Winter', 65],
  ['Map case', 'Hiking', 12.5],
  ['Cool box', 'Camping', 58],
  ['Bike lock', 'Cycling', 41],
];

/** So few that the first group can be open with the totals of all the others in sight. */
const LINES_OF_FIRST_REGION = 4;

/** The first region has its few lines, and the others share the rest. */
function regionOf(id: number, count: number): string {
  const line = id - LINES_OF_FIRST_REGION - 1;
  if (line < 0) {
    return REGIONS[0];
  }
  const others = REGIONS.length - 1;
  return REGIONS[1 + Math.floor((line * others) / (count - LINES_OF_FIRST_REGION))];
}

/** Made up from its number, so a line is the same each time. */
function saleOf(id: number, count: number): Sale {
  const [product, category, price] = PRODUCTS[(id - 1) % PRODUCTS.length];
  return {
    id,
    product,
    category,
    price,
    region: regionOf(id, count),
    quarter: QUARTERS[(id * 3) % QUARTERS.length],
    state: STATES[(id * 5) % STATES.length],
    trend: Array.from({ length: 12 }, (_, month) => ((id * 13 + month * month * 11) % 40) + month),
    units: ((id * 37) % 180) + 20,
    revenue: '=[units] * [price]',
  };
}

export const salesOf = (count: number): readonly Sale[] =>
  Array.from({ length: count }, (_, index) => saleOf(index + 1, count));
