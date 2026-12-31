import { type ChartName, inWords } from './chart-names';

/**
 * The name in the room there is. It loses its first parts, "… Q1", and only then its end: the last
 * part tells it from the others. Empty when no letter fits.
 */
export function fitName(name: ChartName, room: number, measure: (text: string) => number): string {
  const candidates = name.map((_, from) => `${from > 0 ? '… ' : ''}${inWords(name.slice(from))}`);
  return (
    candidates.find((text) => measure(text) <= room) ?? cutText(name.at(-1) ?? '', room, measure)
  );
}

/** Not those that a number has inside, as `1 234` in French: they never part a line. */
const SPACES = /[^\S\u00a0\u202f]+/;

/** The text in lines that fit. Only a word that is longer than a line is broken. */
export function wrapText(
  text: string,
  room: number,
  measure: (text: string) => number,
): readonly string[] {
  const words = text.split(SPACES).filter((word) => word);
  const lines: string[] = [];
  for (const part of words.flatMap((word) => breakWord(word, room, measure))) {
    const longer = `${lines.at(-1)} ${part}`;
    if (lines.length > 0 && measure(longer) <= room) {
      lines[lines.length - 1] = longer;
    } else {
      lines.push(part);
    }
  }
  return lines;
}

function breakWord(
  word: string,
  room: number,
  measure: (text: string) => number,
): readonly string[] {
  const parts: string[] = [];
  let left = Array.from(word);
  while (left.length > 1 && measure(left.join('')) > room) {
    const letters = left;
    const start = (count: number) => letters.slice(0, count).join('');
    const count = Math.max(
      1,
      mostThatFit(left.length, (many) => measure(start(many)) <= room),
    );
    parts.push(start(count));
    left = left.slice(count);
  }
  return [...parts, left.join('')];
}

/** The longest start that fits. */
function cutText(text: string, room: number, measure: (text: string) => number): string {
  const letters = Array.from(text);
  const cutAt = (count: number) => `${letters.slice(0, count).join('').trimEnd()}…`;
  const count = mostThatFit(letters.length, (many) => measure(cutAt(many)) <= room);
  return count > 0 ? cutAt(count) : '';
}

/** Fewer than `all`, found by halves: a name may have thousands of letters. */
function mostThatFit(all: number, fits: (count: number) => boolean): number {
  let most = 0;
  let tooMany = all;
  while (tooMany - most > 1) {
    const middle = Math.floor((most + tooMany) / 2);
    if (fits(middle)) {
      most = middle;
    } else {
      tooMany = middle;
    }
  }
  return most;
}
