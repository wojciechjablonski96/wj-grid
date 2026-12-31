import { chartScale, shareOf, spanOfLines, spanWithZero, tickLabels } from './chart-scale';

const ticks = (low: number, high: number, steps: number) => chartScale({ low, high }, steps).ticks;
const labels = (low: number, high: number, steps: number, locale = 'en') =>
  tickLabels(chartScale({ low, high }, steps), locale);

describe('chartScale (#891)', () => {
  it.each([
    [0, 100, 5, [0, 20, 40, 60, 80, 100]],
    [0, 97, 4, [0, 50, 100]],
    [-30, 0, 3, [-30, -20, -10, 0]],
    [-5, 12, 4, [-5, 0, 5, 10, 15]],
    [0, 0.3, 3, [0, 0.1, 0.2, 0.3]],
    [1, 1.1, 1, [1, 1.1]],
    [950_000, 1_050_000, 2, [950_000, 1_000_000, 1_050_000]],
  ])('from %d to %d in %d steps has round ends', (low, high, steps, expected) => {
    expect(ticks(low, high, steps)).toEqual(expected);
  });

  it.each([
    ['one positive number', 5, [0, 5]],
    ['one negative number', -5, [-5, 0]],
    ['zeros', 0, [0, 1]],
  ])('of %s starts or ends at zero', (_, value, expected) => {
    expect(ticks(value, value, 1)).toEqual(expected);
  });

  it('is from 0 to 1 without a number', () => {
    expect(chartScale(null, 1).ticks).toEqual([0, 1]);
  });

  it('has a step at least, however small the room', () => {
    expect(ticks(0, 100, 0)).toEqual([0, 100]);
  });

  it.each([
    ['very large', 0, 1e300],
    ['on both sides', -1e300, 1e300],
    ['very small', 0, 1e-300],
    ['nearly the same', 1e16, 1e16 + 2],
  ])('has different ticks around numbers that are %s', (_, low, high) => {
    const scale = chartScale({ low, high }, 4);
    expect(scale.ticks.length).toBeGreaterThan(1);
    expect(scale.ticks.length).toBeLessThan(8);
    expect(new Set(scale.ticks).size).toBe(scale.ticks.length);
    expect(scale.ticks[0]).toBeLessThanOrEqual(low);
    expect(scale.ticks.at(-1)).toBeGreaterThanOrEqual(high);
  });

  it('gives each number its share of the way', () => {
    const scale = chartScale({ low: -50, high: 50 }, 2);
    expect([-50, 0, 25, 50].map((value) => shareOf(scale, value))).toEqual([0, 0.5, 0.75, 1]);
  });
});

describe('the span of a chart (#891)', () => {
  it('of columns has zero', () => {
    expect(spanWithZero({ low: 3, high: 9 })).toEqual({ low: 0, high: 9 });
    expect(spanWithZero({ low: -9, high: -3 })).toEqual({ low: -9, high: 0 });
  });

  it.each([
    ['near each other', { low: 90, high: 100 }, { low: 90, high: 100 }],
    ['with the nearest to zero at half', { low: 50, high: 100 }, { low: 50, high: 100 }],
    ['with one near zero', { low: 49, high: 100 }, { low: 0, high: 100 }],
    ['all negative, near each other', { low: -100, high: -90 }, { low: -100, high: -90 }],
    ['all negative, with one near zero', { low: -100, high: -10 }, { low: -100, high: 0 }],
    ['on both sides', { low: -1, high: 100 }, { low: -1, high: 100 }],
  ])('of lines %s', (_, span, expected) => {
    expect(spanOfLines(span)).toEqual(expected);
  });
});

describe('tickLabels (#891)', () => {
  it('are short, with the digits that tell them apart', () => {
    expect(labels(950_000, 1_050_000, 2)).toEqual(['950K', '1M', '1.05M']);
    expect(labels(0, 0.3, 3)).toEqual(['0', '0.1', '0.2', '0.3']);
  });

  it.each(['en', 'it', 'de', 'ja', 'hi', 'ar-EG'])('are never the same in %s', (locale) => {
    const found = [labels(99_900, 100_100, 4, locale), labels(12_345_000, 12_346_000, 5, locale)];
    found.forEach((list) => expect(new Set(list).size).toBe(list.length));
  });

  it('have an exponent where a short form has no word', () => {
    expect(labels(0, 1e18, 2)).toEqual(['0', '5E17', '1E18']);
    expect(labels(0, 1e300, 2)).toEqual(['0', '5E299', '1E300']);
    expect(labels(0, 1e-12, 2)).toEqual(['0', '5E-13', '1E-12']);
  });
});
