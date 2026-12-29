/** Somebody of an invented company goes to see a customer. */
export interface Visit {
  readonly id: number;
  readonly name: string;
  readonly country: string;
  /** The name is on the server: see `CustomerServer`. */
  readonly customerId: number;
}

export const VISITS: readonly Visit[] = [
  { id: 1, name: 'Amara Osei', country: 'Portugal', customerId: 4 },
  { id: 2, name: 'Bruno Keller', country: 'Austria', customerId: 17 },
  { id: 3, name: 'Chloé Martin', country: 'France', customerId: 23 },
  { id: 4, name: 'Dario Fontana', country: 'Italy', customerId: 8 },
  { id: 5, name: 'Élodie Bernard', country: 'Belgium', customerId: 31 },
  { id: 6, name: 'Farid Nassar', country: 'Greece', customerId: 12 },
];

export const COUNTRIES: readonly string[] = [
  'Austria',
  'Belgium',
  'Bulgaria',
  'Croatia',
  'Cyprus',
  'Czechia',
  'Denmark',
  'Estonia',
  'Finland',
  'France',
  'Germany',
  'Greece',
  'Hungary',
  'Ireland',
  'Italy',
  'Latvia',
  'Lithuania',
  'Luxembourg',
  'Malta',
  'Netherlands',
  'Poland',
  'Portugal',
  'Romania',
  'Slovakia',
  'Slovenia',
  'Spain',
  'Sweden',
];
