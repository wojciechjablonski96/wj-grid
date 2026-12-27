/** A part of an invented company, under another one. */
export interface Unit {
  readonly id: string;
  /** `null` at the top. */
  readonly parentId: string | null;
  readonly name: string;
  readonly people: number;
}

export const UNITS: readonly Unit[] = [
  { id: 'north', parentId: null, name: 'North', people: 42 },
  { id: 'north-shop', parentId: 'north', name: 'Shop', people: 26 },
  { id: 'north-counter', parentId: 'north-shop', name: 'Counter', people: 17 },
  { id: 'north-storage', parentId: 'north-shop', name: 'Storage', people: 9 },
  { id: 'north-office', parentId: 'north', name: 'Office', people: 16 },
  { id: 'south', parentId: null, name: 'South', people: 31 },
  { id: 'south-shop', parentId: 'south', name: 'Shop', people: 19 },
  { id: 'south-repairs', parentId: 'south', name: 'Repairs', people: 12 },
];
