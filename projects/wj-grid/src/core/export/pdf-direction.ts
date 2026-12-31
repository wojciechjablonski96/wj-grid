/** For a class of a regular expression: the blocks whose letters go from right to left. */
export const RIGHT_TO_LEFT_RANGES = String.raw`\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe\u{10800}-\u{10fff}\u{1e800}-\u{1efff}`;
/** For a class: a letter, or a mark that counts as one for the direction. */
export const STRONG = String.raw`\p{L}\u200e\u200f\u061c`;

const RIGHT_TO_LEFT = new RegExp(String.raw`[${RIGHT_TO_LEFT_RANGES}\u200f]`, 'u');

/** Whether a text has a character that goes from right to left. */
export function hasRightToLeft(text: string): boolean {
  return RIGHT_TO_LEFT.test(text);
}
