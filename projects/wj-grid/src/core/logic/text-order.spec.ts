import { describe, expect, it } from 'vitest';
import { textOrder } from './text-order';

const LOCALES = ['en', 'it', 'pl', 'de', 'tr', 'da', 'ja', 'ar'];

/** Texts where splitting into runs is easy to get wrong. */
const TRICKY = [
  '',
  ' ',
  'a',
  'A',
  'á',
  'ab',
  'ab1',
  'ab-2',
  'ab 2',
  'ab10',
  'ab02',
  'ab2',
  'ab2x',
  'al',
  'alp',
  'alpha',
  'alpha 1',
  'alpha 10',
  'Élan 3',
  'elan 3',
  'Elan 20',
  'item 2',
  'item 10',
  'item 002',
  'item 0',
  '00',
  '0',
  '7',
  '10',
  '1234567890123456',
  '1234567890123457',
  'x',
  'x-',
  'x--',
  'x-1',
  'Straße',
  'strasse',
  'ch',
  'cz',
  'ı',
  'I',
  'i',
  'İ',
  'ä',
  'ae',
  'z',
  'ø',
  'aa',
  '٣',
  'a٣',
  'a3',
  '日本 2',
  '日本 10',
];

/** A seeded generator, so a failing case can be found again. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function fuzzTexts(count: number, seed: number): string[] {
  const pieces = ['a', 'b', 'á', 'ß', 'ss', 'ch', 'ı', 'I', ' ', '-', '1', '2', '10', '00', '٣'];
  const next = random(seed);
  return Array.from({ length: count }, () => {
    const length = Math.floor(next() * 5);
    return Array.from({ length }, () => pieces[Math.floor(next() * pieces.length)]).join('');
  });
}

/** Every pair of texts compares through the keys as the collator compares the texts. */
function expectCollatorOrder(locale: string, texts: readonly string[]): void {
  const order = textOrder(locale);
  const { keys, compare } = order.keysOf(texts);
  const mismatches: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = 0; j < texts.length; j++) {
      const expected = Math.sign(order.compare(texts[i], texts[j]));
      if (Math.sign(compare(keys[i], keys[j])) !== expected) {
        mismatches.push(`${JSON.stringify(texts[i])} vs ${JSON.stringify(texts[j])}`);
      }
    }
  }
  expect(mismatches, locale).toEqual([]);
}

describe('textOrder', () => {
  it('compares two texts with the collator: base letters, numeric runs', () => {
    const { compare } = textOrder('it');

    expect(compare('item 2', 'item 10')).toBeLessThan(0);
    expect(compare('Élan', 'elan')).toBe(0);
    expect(compare('b', 'a')).toBeGreaterThan(0);
  });

  it('keeps the texts and their order in the keys', () => {
    const texts = ['b', 'a 2', 'a 10'];

    const { keys } = textOrder('en').keysOf(texts);

    expect(keys.map((key) => key.text)).toEqual(texts);
  });

  it('orders the keys of tricky texts as the collator orders the texts', () => {
    for (const locale of LOCALES) {
      expectCollatorOrder(locale, TRICKY);
    }
  });

  it('orders the keys of random texts as the collator orders the texts', () => {
    for (const [index, locale] of LOCALES.entries()) {
      expectCollatorOrder(locale, fuzzTexts(150, 271 + index));
    }
  });

  it('sorts many texts as the collator does', () => {
    const texts = fuzzTexts(2000, 7);
    const order = textOrder('pl');
    const { keys, compare } = order.keysOf(texts);

    const byKeys = [...keys].sort(compare).map((key) => key.text);
    const byCollator = [...texts].sort(order.compare);

    expect(byKeys.map((text, i) => order.compare(text, byCollator[i]))).toEqual(texts.map(() => 0));
  });
});
