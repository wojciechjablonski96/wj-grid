import type { ChartName } from './chart-names';

/**
 * The name in the room there is. It loses its first parts, "… Q1", and only then its end: the last
 * part tells it from the others. Empty when no letter fits.
 */
export function fitName(name: ChartName, room: number, measure: (text: string) => number): string {
  const candidates = name.map((_, from) => `${from > 0 ? '… ' : ''}${name.slice(from).join(', ')}`);
  return (
    candidates.find((text) => measure(text) <= room) ?? cutText(name.at(-1) ?? '', room, measure)
  );
}

/** The longest start that fits, found by halves: a name may have thousands of letters. */
function cutText(text: string, room: number, measure: (text: string) => number): string {
  const letters = Array.from(text);
  const cutAt = (count: number) => `${letters.slice(0, count).join('').trimEnd()}…`;
  let fits = 0;
  let tooMany = letters.length;
  while (tooMany - fits > 1) {
    const middle = Math.floor((fits + tooMany) / 2);
    if (measure(cutAt(middle)) <= room) {
      fits = middle;
    } else {
      tooMany = middle;
    }
  }
  return fits > 0 ? cutAt(fits) : '';
}
