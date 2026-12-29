import type { WjGridEditorOption } from '../model/wj-grid-editor-base';
import {
  activeOption,
  foldOptions,
  indexOfValue,
  longestLabels,
  searchOptions,
} from './option-search';
import { textFold } from './text-fold';

/* Finding one option of a list (#786, D4 and D5). */

const optionsOf = (...labels: string[]): readonly WjGridEditorOption[] =>
  labels.map((label, value) => ({ value, label }));

/** The labels found for `text`, in order. */
function search(labels: readonly string[], text: string, locale = 'en'): string[] {
  const fold = textFold(locale);
  const found = searchOptions(foldOptions(optionsOf(...labels), fold), fold(text));
  return found.map(({ option }) => option.label);
}

describe('searchOptions', () => {
  it('finds a text anywhere in a label, whatever the case and the accents', () => {
    expect(search(['Forlì', 'Roma', 'San Forlimpopoli'], 'FORLI')).toEqual([
      'Forlì',
      'San Forlimpopoli',
    ]);
  });

  it('keeps the letters a language has of its own', () => {
    expect(search(['Åmål', 'Alvesta'], 'a', 'sv')).toEqual(['Alvesta']);
    expect(search(['Åmål', 'Alvesta'], 'a', 'en')).toEqual(['Åmål', 'Alvesta']);
  });

  it('puts the label that equals the text first, then those that start with it, then the rest', () => {
    const labels = ['New Rome', 'Romeo', 'Old Rome', 'Rome', 'Rome North'];
    expect(search(labels, 'rome')).toEqual(['Rome', 'Romeo', 'Rome North', 'New Rome', 'Old Rome']);
  });

  it('takes no notice of the spaces around a label', () => {
    expect(search(['Rome North', ' Rome '], 'rome')).toEqual([' Rome ', 'Rome North']);
  });

  it('gives every option for no text, and none for one that is nowhere', () => {
    expect(search(['b', 'a'], '')).toEqual(['b', 'a']);
    expect(search(['b', 'a'], 'x')).toEqual([]);
  });

  it('keeps two options with the same label', () => {
    expect(search(['Rome', 'Rome'], 'rome')).toEqual(['Rome', 'Rome']);
  });
});

describe('activeOption', () => {
  const fold = textFold('en');
  const active = (labels: readonly string[], text: string, value: unknown): number =>
    activeOption(foldOptions(optionsOf(...labels), fold), fold(text), value);

  it('is the first one', () => {
    expect(active(['Milan', 'Rome'], 'm', 1)).toBe(0);
  });

  it('is the one whose label equals the text, wherever it is', () => {
    expect(active(['Rome North', 'Rome'], 'ROME', null)).toBe(1);
  });

  it('is the one of the cell among equal labels', () => {
    expect(active(['Rome', 'Rome', 'Rome'], 'rome', 1)).toBe(1);
    expect(active(['Rome', 'Rome', 'Rome'], 'rome', 9)).toBe(0);
  });

  it('is none when nothing is found', () => {
    expect(active([], 'rome', 1)).toBe(-1);
  });
});

describe('indexOfValue', () => {
  it('finds a value as the grid compares them: a date by its time', () => {
    const options = [
      { value: null, label: 'None' },
      { value: new Date(2026, 0, 1), label: 'New year' },
    ];
    expect(indexOfValue(options, new Date(2026, 0, 1))).toBe(1);
    expect(indexOfValue(options, null)).toBe(0);
    expect(indexOfValue(options, 'x')).toBe(-1);
  });
});

describe('longestLabels', () => {
  it('gives those with most characters, the longest first', () => {
    expect(longestLabels(optionsOf('a', 'dddd', 'bb', 'ccc'), 2)).toEqual(['dddd', 'ccc']);
    expect(longestLabels(optionsOf('a'), 5)).toEqual(['a']);
  });
});
