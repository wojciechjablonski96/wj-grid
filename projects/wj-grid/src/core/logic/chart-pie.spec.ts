import { drawPie, piePartsOf, whyNoPie } from './chart-pie';
import { chartData, chartFrame } from './chart-shapes.testing';

const partsOf = (...numbers: (number | null)[]) => piePartsOf(chartData(numbers));
const shares = (parts: ReturnType<typeof partsOf>) => parts.map(({ share }) => share);

describe('whyNoPie (#891)', () => {
  const wrong = (...numbers: (number | null)[]) => {
    const data = chartData(numbers);
    return { ...data, series: data.series.map((one) => ({ ...one, hasWrong: true })) };
  };

  it.each([
    ['nothing against it', chartData([1, 2]), null],
    ['two series', chartData([-1], [2]), 'series'],
    ['a wrong formula, though a number is negative', wrong(-1, null), 'wrong'],
    ['a negative number', chartData([3, -1]), 'negative'],
    ['only zeros and blanks', chartData([0, null]), 'nothing'],
    ['no series', chartData(), 'nothing'],
  ])('with %s', (_, data, expected) => {
    expect(whyNoPie(data)).toBe(expected);
  });
});

describe('piePartsOf (#891)', () => {
  it('has a part for each number, in the order of the places', () => {
    const parts = partsOf(1, null, 3);
    expect(parts.map(({ name, place, color }) => [name[0], place, color])).toEqual([
      ['p1', 0, 0],
      ['p3', 2, 1],
    ]);
    expect(shares(parts)).toEqual([0.25, 0.75]);
  });

  it('shows six, and of seven the five largest and the others', () => {
    expect(partsOf(1, 2, 3, 4, 5, 6)).toHaveLength(6);
    const parts = partsOf(7, 1, 6, 5, 2, 4, 3);
    expect(parts.map(({ place }) => place)).toEqual([0, 2, 3, 5, 6, null]);
    expect(parts.at(-1)).toMatchObject({ color: 'other', name: [], share: 3 / 28, value: 3 });
  });

  it('takes the first of equal ones', () => {
    const parts = partsOf(1, 1, 1, 1, 1, 1, 1);
    expect(parts.map(({ place }) => place)).toEqual([0, 1, 2, 3, 4, null]);
  });

  it('names parts apart that have the same name', () => {
    const data = { ...chartData([1, 2]), placeName: () => ['Rossi'] };
    expect(piePartsOf(data).map(({ name }) => name)).toEqual([['Rossi (1)'], ['Rossi (2)']]);
  });
});

describe('drawPie (#891)', () => {
  const draw = (numbers: (number | null)[], change = {}) =>
    drawPie(chartData(numbers), chartFrame(change));

  it('starts at the top and goes clockwise', () => {
    const [first] = draw([1, 3]).marks;
    const [, startX, startY, endX, endY] = /L(\S+) (\S+)A.* (\S+) (\S+)Z/.exec(first.path) ?? [];
    expect(Number(startX)).toBe(300);
    expect(Number(startY)).toBeLessThan(150);
    expect(Number(endX)).toBeGreaterThan(300);
    expect(Number(endY)).toBe(150);
  });

  it('is the same from right to left', () => {
    expect(draw([1, 3], { isRtl: true })).toEqual(draw([1, 3]));
  });

  it('is a circle with one part', () => {
    const { marks, texts } = draw([5]);
    expect(marks).toHaveLength(1);
    expect(marks[0].path.match(/A/g)).toHaveLength(2);
    expect(texts.map(({ text }) => text)).toEqual(['100%']);
  });

  it('leaves out a part of nothing', () => {
    expect(draw([1, 0, 1]).marks.map(({ color }) => color)).toEqual([0, 2]);
  });

  it('writes the percentages beside the parts, where they fit', () => {
    const { texts } = draw([500, 1, 1, 500]);
    expect(texts.map(({ text }) => text)).toEqual(['49.9%', '0.1%', '49.9%']);
    texts.forEach(({ x, y }) => {
      expect(Math.hypot(x - 300, y - 150)).toBeGreaterThan(100);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(300);
    });
  });

  it('has every place in it, the others and the blanks too', () => {
    expect(draw([1, 2, 3, 4, 5, 6, 7, null]).shownPlaces).toBe(8);
  });

  it('is empty in a box that is too small', () => {
    expect(draw([1], { width: 20 })).toMatchObject({ marks: [], shownPlaces: 0 });
  });
});
