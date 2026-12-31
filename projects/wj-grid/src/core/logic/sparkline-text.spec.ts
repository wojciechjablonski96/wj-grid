import { WJ_GRID_EN, WJ_GRID_IT } from '../i18n/wj-grid-texts';
import { type WjGridSparklineTextOptions, wjGridSparklineText } from './sparkline-text';

function wordsIn(set: typeof WJ_GRID_EN, options?: WjGridSparklineTextOptions) {
  return wjGridSparklineText({ texts: () => set.texts, locale: () => set.locale }, options);
}

describe('wjGridSparklineText (#890)', () => {
  const english = wordsIn(WJ_GRID_EN);
  const italian = wordsIn(WJ_GRID_IT);

  it('says how many values, the first, the last, the lowest and the highest', () => {
    expect(english([3, 20, 2, 18])).toBe('4 values: first 3, last 18, lowest 2, highest 20');
    expect(italian([3, 20, 2, 18])).toBe('4 valori: primo 3, ultimo 18, minimo 2, massimo 20');
  });

  it('says how many places have a number', () => {
    expect(english([null, 3, undefined, 5, Number.NaN])).toBe(
      '2 of 5 values: first 3, last 5, lowest 3, highest 5',
    );
    expect(italian([null, 3, undefined, 5, Number.NaN])).toBe(
      '2 valori su 5: primo 3, ultimo 5, minimo 3, massimo 5',
    );
  });

  it('says one number among blanks once', () => {
    expect(english([null, 3, null])).toBe('1 of 3 values: 3');
    expect(italian([null, 3, null])).toBe('1 valore su 3: 3');
  });

  it('is the number itself in a series of one place', () => {
    expect(english([1234.5])).toBe('1,234.5');
  });

  it('is empty without a number, and for what is no list', () => {
    for (const values of [[], [null], null, undefined, 7, 'text', {}]) {
      expect(english(values)).toBe('');
    }
  });

  it('writes the numbers as the locale does', () => {
    expect(italian([1234567.5, 1])).toContain('primo 1.234.567,5');
    expect(english([1234567.5, 1])).toContain('first 1,234,567.5');
  });

  it('writes small numbers with the digits that tell them apart', () => {
    expect(english([0.0001, 0.00042])).toBe(
      '2 values: first 0.0001, last 0.00042, lowest 0.0001, highest 0.00042',
    );
    expect(english([12.3456])).toBe('12.346');
  });

  it('writes the numbers as the app says', () => {
    const inEuros = wordsIn(WJ_GRID_EN, { format: (value) => `€ ${value}` });
    expect(inEuros([3, 18])).toBe('2 values: first € 3, last € 18, lowest € 3, highest € 18');
    expect(inEuros([3])).toBe('€ 3');
  });

  it('follows a language that changes', () => {
    let set = WJ_GRID_EN;
    const text = wjGridSparklineText({ texts: () => set.texts, locale: () => set.locale });
    expect(text([1.5, 2])).toContain('first 1.5');
    set = WJ_GRID_IT;
    expect(text([1.5, 2])).toContain('primo 1,5');
  });
});
