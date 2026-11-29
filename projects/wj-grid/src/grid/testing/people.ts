/** The row type of the component specs that need many rows and do not care about their values. */
export interface Person {
  id: number;
  name: string;
  age: number;
  city: string;
}

/** `count` people with predictable values: row `i` has id `i`, name `Pi`, age `i`, city `Ci`. */
export function people(count: number): Person[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    name: `P${index}`,
    age: index,
    city: `C${index}`,
  }));
}
