/**
 * What `record` has for `key`. Reading `record[key]` also finds what every object inherits, as for
 * a column whose id is `constructor` (#721).
 */
export function ownValue<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
