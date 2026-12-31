import { RIGHT_TO_LEFT_RANGES } from './pdf-direction';

const MARKS_OF_DIRECTION = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;
const LETTER = String.raw`(?=\p{L})[${RIGHT_TO_LEFT_RANGES}]`;
const MARKS = String.raw`[\p{M}\u200c\u200d]*`;
/** Letters from right to left with the spaces and signs between them; the space at each side. */
const RUN = new RegExp(String.raw`( ?)(${LETTER}(?:[^\p{L}\p{N}]*${LETTER})*${MARKS})( ?)`, 'u');
/** After a split each run comes with what is before it and its two spaces. */
const PARTS_OF_RUN = 4;
const PLACE_OF_RUN = 2;

/**
 * The characters of a glyph from left to right as they are seen, which is what the programs that
 * read a PDF expect, and turn (#893, D6). Simpler than the rules of a browser: a line whose order
 * is not simple has its exact text too.
 */
export function onScreen(text: string, isRtl: boolean): string {
  const parts = text
    .replace(MARKS_OF_DIRECTION, '')
    .split(RUN)
    .map((part, index) => (index % PARTS_OF_RUN === PLACE_OF_RUN ? turned(part) : part));
  return (isRtl ? parts.reverse() : parts).join('');
}

function turned(run: string): string {
  return [...run].reverse().join('');
}
