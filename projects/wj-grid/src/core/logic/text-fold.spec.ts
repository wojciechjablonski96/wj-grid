import { foldWithPlaces, textFold } from './text-fold';

/* Which letters count as the same, by language (#272, D5). */

describe('textFold', () => {
  it.each([
    ['it', 'PERCHÉ', 'perche'],
    ['it', 'Città', 'citta'],
    ['de', 'Müller', 'muller'],
    ['de', 'Straße', 'STRASSE'],
    ['en', 'Åke', 'ake'],
    ['en', 'Łódź', 'lodz'],
    ['en', 'ﬁne', 'fine'],
    ['en', 'Ñandú', 'nandu'],
    ['tr', 'IŞIK', 'ışık'],
    ['tr', 'İzmir', 'izmir'],
    ['lt', 'Y', 'i'],
    ['ar', 'مُحَمَّد', 'محمد'],
    ['ar', 'محـــمد', 'محمد'],
    ['de', 'Kranken\u00ADhaus', 'krankenhaus'],
    ['el', 'Οδός', 'οδος'],
  ])('in %s, "%s" and "%s" are the same', (locale, a, b) => {
    const fold = textFold(locale);
    expect(fold(a)).toBe(fold(b));
  });

  it.each([
    ['sv', 'Åke', 'ake'],
    ['pl', 'Łódź', 'lodz'],
    ['es', 'Ñandú', 'nandu'],
    ['tr', 'ışık', 'işik'],
    ['ru', 'Йод', 'иод'],
    ['hi', 'की', 'क'],
  ])('in %s, "%s" and "%s" are not', (locale, a, b) => {
    const fold = textFold(locale);
    expect(fold(a)).not.toBe(fold(b));
  });

  it.each(['en', 'sv', 'pl', 'vi'])('in %s, a letter and its decomposed form are the same', (l) => {
    const fold = textFold(l);
    for (const text of ['Åke', 'Łódź', 'Ñandú', 'Việt']) {
      expect(fold(text.normalize('NFD'))).toBe(fold(text));
    }
  });

  it('keeps digits, spaces and punctuation', () => {
    expect(textFold('en')('A-1 (b)')).toBe('a-1 (b)');
  });

  it.each(['en', 'it', 'sv', 'tr', 'lt', 'de', 'ar'])(
    'in %s, a text folds to what its characters fold to, one by one (#294)',
    (locale) => {
      const fold = textFold(locale);
      const texts = [
        'Ada ROSSI 12',
        'I i J',
        'André CITTÀ Ø',
        'ŁÓDŹ K\u212a ß',
        'مُحَمَّد Ada',
        '😀 Z',
        '\ud83d Q',
      ];
      for (const text of texts) {
        expect(fold(text)).toBe([...text].map((character) => fold(character)).join(''));
      }
    },
  );
});

describe('foldWithPlaces (#882, D9)', () => {
  it.each(['en', 'it', 'sv', 'tr', 'lt', 'de', 'ar', 'hi', 'vi', 'ko'])(
    'in %s, folds to the same text as textFold',
    (locale) => {
      const fold = textFold(locale);
      const place = foldWithPlaces(locale, fold);
      const texts = [
        'Ada ROSSI 12',
        'André CITTÀ Ø',
        'Việt Nam'.normalize('NFD'),
        'Straße ﬁne I i İ',
        'مُحَمَّد',
        'की हिन्दी',
        '한국어'.normalize('NFD'),
        '👩‍⚕️ 🇮🇹 Z',
        'a\r\nb',
      ];
      for (const text of texts) {
        expect(place(text).folded).toBe(fold(text));
      }
    },
  );

  it('tells where each character came from', () => {
    const { folded, starts, ends } = foldWithPlaces('de', textFold('de'))('Me\u0301ß\u00ad!');
    expect(folded).toBe('mess!');
    expect(starts).toEqual([0, 1, 3, 3, 5]);
    expect(ends).toEqual([1, 3, 4, 4, 6]);
  });
});
