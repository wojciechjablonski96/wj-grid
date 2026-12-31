import type { WjGridEditorOption } from '../model/wj-grid-editor-base';
import { isSameValue } from './same-value';

/* Finding one option of a list by its label (#786, D4 and D5). A text given here is trimmed and folded. */

/** An option, with its label as the search compares it. */
export interface FoldedOption {
  readonly option: WjGridEditorOption;
  readonly folded: string;
}

/** Folds every label once: a search then compares texts only. */
export function foldOptions(
  options: readonly WjGridEditorOption[],
  fold: (text: string) => string,
): readonly FoldedOption[] {
  return options.map((option) => ({ option, folded: fold(option.label.trim()) }));
}

/**
 * The options whose label contains `text`: the labels that equal it, those that start with it, then
 * the others, each in the order of the app.
 */
export function searchOptions(
  options: readonly FoldedOption[],
  text: string,
): readonly FoldedOption[] {
  if (text === '') {
    return options;
  }
  const equal: FoldedOption[] = [];
  const starting: FoldedOption[] = [];
  const containing: FoldedOption[] = [];
  for (const option of options) {
    const at = option.folded.indexOf(text);
    if (option.folded === text) {
      equal.push(option);
    } else if (at === 0) {
      starting.push(option);
    } else if (at > 0) {
      containing.push(option);
    }
  }
  return [...equal, ...starting, ...containing];
}

/**
 * The index of the option a search makes active: the first whose label equals `text`, else the first
 * one; of several equal labels, the one with the `value` of the cell. -1 when nothing is found.
 */
export function activeOption(found: readonly FoldedOption[], text: string, value: unknown): number {
  if (found.length === 0) {
    return -1;
  }
  const first = Math.max(
    0,
    found.findIndex(({ folded }) => folded === text),
  );
  const label = found[first].folded;
  const ofCell = found.findIndex(
    ({ option, folded }) => folded === label && isSameValue(option.value, value),
  );
  return ofCell < 0 ? first : ofCell;
}

/** The index of the first option with `value`, or -1. */
export function indexOfValue(options: readonly WjGridEditorOption[], value: unknown): number {
  return options.findIndex((option) => isSameValue(option.value, value));
}

/** The `count` labels with most characters, the longest first: those to measure for a width. */
export function longestLabels(options: readonly WjGridEditorOption[], count: number): string[] {
  return options
    .map(({ label }) => label)
    .sort((a, b) => b.length - a.length)
    .slice(0, count);
}
