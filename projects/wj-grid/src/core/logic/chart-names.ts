/**
 * The name of a place or a series: the names of the groups around it, the outermost first, and its
 * own. In parts, as one that is too long loses the first ones (#891, D11).
 */
export type ChartName = readonly string[];

export function inWords(name: ChartName): string {
  return name.join(', ');
}

/** How many parts at the front are the same in all the names; never the last part of one. */
export function sharedParts(names: readonly ChartName[]): number {
  if (names.length === 0) {
    return 0;
  }
  const [first] = names;
  const most = names.reduce((least, name) => Math.min(least, name.length - 1), Infinity);
  let count = 0;
  while (count < most && names.every((name) => name[count] === first[count])) {
    count++;
  }
  return count;
}

/** A name without its first parts; its last one always stays. */
export function withoutParts(name: ChartName, count: number): ChartName {
  return name.slice(Math.min(count, name.length - 1));
}

/** The names, with "(1)", "(2)" after those that are the same; never a name that is there already. */
export function distinctNames(names: readonly ChartName[]): ChartName[] {
  const keys = names.map(keyOf);
  const total = new Map<string, number>();
  keys.forEach((key) => total.set(key, (total.get(key) ?? 0) + 1));
  const seen = new Map<string, number>();
  return names.map((name, index) => {
    const key = keys[index];
    if (total.get(key) === 1) {
      return name;
    }
    let number = (seen.get(key) ?? 0) + 1;
    while (total.has(keyOf(numbered(name, number)))) {
      number++;
    }
    seen.set(key, number);
    return numbered(name, number);
  });
}

function keyOf(name: ChartName): string {
  return JSON.stringify(name);
}

function numbered(name: ChartName, number: number): ChartName {
  return [...name.slice(0, -1), `${name.at(-1)} (${number})`];
}
