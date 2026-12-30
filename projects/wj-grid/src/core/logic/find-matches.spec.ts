import {
  type FindTexts,
  findFold,
  findText,
  matchesOf,
  needleOf,
  nextMatch,
  occurrencesOf,
  previousMatch,
} from './find-matches';
import { foldWithPlaces, textFold } from './text-fold';

/* What is found in the texts of the rows (#882, D1, D2, D6 and D18). */

const fold = textFold('en');
const NONE_COVERED = () => (): boolean => false;

/** The matches in rows given as the texts of their columns, in the order of the app. */
function find(
  needle: string,
  rows: readonly (readonly string[])[],
  options: Partial<FindTexts> = {},
): readonly number[] {
  const texts = rows.map((row) => findFold(fold)(findText(row)));
  const places = rows[0].map((_, place) => place);
  return matchesOf(needleOf(needle, fold), {
    texts,
    places,
    isRowWhole: false,
    coverOf: NONE_COVERED,
    ...options,
  });
}

describe('needleOf', () => {
  it.each([
    ['  Anna  Rossi ', 'anna rossi'],
    ['Città\u00a0\t alta', 'citta alta'],
    ['a \u200b b', 'a b'],
    [' \n ', ''],
    ['\u00ad', ''],
  ])('is one phrase, folded, with one space for each run: "%s"', (text, needle) => {
    expect(needleOf(text, fold)).toBe(needle);
  });
});

describe('matchesOf', () => {
  it('has a number for each cell with the needle, in order', () => {
    const rows = [
      ['Anna Rossi', 'Ward 1'],
      ['Rossana', 'ROSS'],
      ['Bo', 'Ward 2'],
    ];
    expect(find('ross', rows)).toEqual([0, 2, 3]);
    expect(find('ward', rows)).toEqual([1, 5]);
    expect(find('zzz', rows)).toEqual([]);
  });

  it('counts a cell once, however often it holds the needle', () => {
    expect(find('a', [['banana']])).toEqual([0]);
  });

  it('finds nothing without a needle', () => {
    expect(find(' ', [['Anna']])).toEqual([]);
  });

  it('looks for the phrase, over any white space', () => {
    expect(find('anna r', [['Anna\n  Rossi']])).toEqual([0]);
    expect(find('rossi anna', [['Anna Rossi']])).toEqual([]);
  });

  it('never finds a phrase over two columns', () => {
    expect(find('anna ward', [['Anna', 'Ward']])).toEqual([]);
  });

  it('keeps the place of a column after a blank one', () => {
    expect(find('ward', [['', 'Ward']])).toEqual([1]);
  });

  it('numbers the columns as they are shown', () => {
    const rows = [
      ['ross', 'x', 'ross'],
      ['x', 'ross', 'x'],
    ];
    expect(find('ross', rows, { places: [2, 0, 1] })).toEqual([1, 2, 3]);
  });

  it('leaves out a covered cell, and asks once for each row with the needle', () => {
    const asked: number[] = [];
    const coverOf = (row: number) => {
      asked.push(row);
      return (place: number): boolean => place === 1;
    };
    const rows = [
      ['x', 'y'],
      ['ross', 'ross'],
    ];
    expect(find('ross', rows, { coverOf })).toEqual([2]);
    expect(asked).toEqual([1]);
  });

  it('has one match for a whole row, on its first number (D4)', () => {
    const rows = [
      ['x', 'ross', 'ross'],
      ['x', 'y', 'z'],
      ['x', 'y', 'ross'],
    ];
    expect(find('ross', rows, { isRowWhole: true })).toEqual([0, 6]);
  });
});

describe('the match to go to', () => {
  const matches = [2, 5, 9];

  it.each([
    [0, 0],
    [2, 0],
    [3, 1],
    [9, 2],
    [10, 0],
  ])('the next one from %i, then the first', (from, place) => {
    expect(nextMatch(matches, from)).toBe(place);
  });

  it.each([
    [10, 2],
    [9, 1],
    [3, 0],
    [2, 2],
    [0, 2],
  ])('the last one before %i, then the last', (before, place) => {
    expect(previousMatch(matches, before)).toBe(place);
  });

  it('is none without matches', () => {
    expect(nextMatch([], 0)).toBe(-1);
    expect(previousMatch([], 0)).toBe(-1);
  });
});

describe('occurrencesOf (D9)', () => {
  const place = foldWithPlaces('en', fold);
  const painted = (needle: string, text: string): readonly string[] =>
    occurrencesOf(needleOf(needle, fold), place(text)).map(({ start, end }) =>
      text.slice(start, end),
    );

  it.each([
    ['an', 'Banana', ['an', 'an']],
    ['citta', 'La CITTÀ alta', ['CITTÀ']],
    ['a b', 'xa \n\t b', ['a \n\t b']],
    ['krankenhaus', 'Kranken\u00adhaus', ['Kranken\u00adhaus']],
    ['e', 'Cafe\u0301!', ['e\u0301']],
    ['strass', 'Straße', ['Straß']],
    ['s', 'ß', ['ß']],
    ['zz', 'Anna', []],
    ['', 'Anna', []],
  ])('of "%s" in "%s"', (needle, text, expected) => {
    expect(painted(needle, text)).toEqual(expected);
  });
});
