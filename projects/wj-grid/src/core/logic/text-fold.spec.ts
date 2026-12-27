import { textFold } from './text-fold';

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
