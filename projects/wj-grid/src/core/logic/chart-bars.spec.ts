import { drawBars } from './chart-bars';
import { chartData, chartFrame, extentsOf, isInBox } from './chart-shapes.testing';

const barsOf = (drawing: ReturnType<typeof drawBars>, mark = 0) =>
  extentsOf(drawing.marks[mark].path);
const range = (length: number) => Array.from({ length }, (_, index) => index + 1);

describe('drawBars (#891)', () => {
  it('has a bar for each number, as long as it is large, the first place on top', () => {
    const [one, two] = barsOf(drawBars(chartData([10, 20]), chartFrame()));
    expect(one.left).toBe(two.left);
    expect(two.right - two.left).toBeCloseTo(2 * (one.right - one.left), 0);
    expect(one.bottom).toBeLessThan(two.top);
  });

  it('has none for a blank', () => {
    expect(barsOf(drawBars(chartData([10, null, 20]), chartFrame()))).toHaveLength(2);
  });

  it('lets negative numbers go the other way from zero, where a line is', () => {
    const drawing = drawBars(chartData([10, -10]), chartFrame());
    const [right, left] = barsOf(drawing);
    expect(left.right).toBe(right.left);
    expect(left.left).toBeLessThan(left.right);
    const [, zero] = drawing.zeroLine.match(/^M([\d.]+)/) ?? [];
    expect(Math.abs(Number(zero) - right.left)).toBeLessThanOrEqual(1);
    expect(drawing.grid.match(/V/g)?.length).toBeGreaterThan(2);
  });

  it('has the series of a place under each other, 2 px apart, in their colours', () => {
    const data = chartData([1], [10, 20], [30, 40]);
    const drawing = drawBars({ ...data, series: data.series.slice(1) }, chartFrame());
    expect(drawing.marks.map(({ color }) => color)).toEqual([1, 2]);
    expect(barsOf(drawing, 1)[0].top - barsOf(drawing, 0)[0].bottom).toBeCloseTo(2, 1);
  });

  it.each([200, 600, 1200])('keeps all in the box at %i px', (width) => {
    const lists = Array.from({ length: 6 }, () => range(500).map((number) => number - 25));
    const drawing = drawBars(chartData(...lists), chartFrame({ width }));
    const extents = drawing.marks.flatMap(({ path }) => extentsOf(path));
    expect(extents.length).toBeGreaterThan(6 * 45);
    extents.forEach((extent) => {
      expect(isInBox(extent, drawing)).toBe(true);
      expect(extent.bottom - extent.top).toBeGreaterThanOrEqual(2.9);
    });
  });

  it('is as high as its box when all fits, and higher when not', () => {
    expect(drawBars(chartData(range(5)), chartFrame()).height).toBe(300);
    const many = drawBars(chartData(range(40)), chartFrame());
    expect(many.shownPlaces).toBe(40);
    expect(many.height).toBeGreaterThan(40 * 12);
    expect(Math.max(...barsOf(many).map(({ bottom }) => bottom))).toBeLessThanOrEqual(many.height);
  });

  it('shows 50 places at most', () => {
    expect(drawBars(chartData(range(300)), chartFrame()).shownPlaces).toBe(50);
  });

  it('gives the names two fifths of the width at most', () => {
    const data = { ...chartData([1]), placeName: () => ['x'.repeat(90)] };
    const drawing = drawBars(data, chartFrame({ width: 300 }));
    const name = drawing.texts.find(({ text }) => text.startsWith('x'));
    expect(name?.text).toBe(`${'x'.repeat(19)}…`);
    expect(barsOf(drawing)[0].left).toBeGreaterThan(120);
  });

  it('has labels of the numbers that do not touch', () => {
    const data = chartData([123_456_789, 123_456_000]);
    const labels = drawBars(data, chartFrame({ width: 260 })).texts.filter(
      ({ anchor }) => anchor === 'middle',
    );
    expect(labels.length).toBeGreaterThan(1);
    labels.slice(1).forEach(({ x, text }, index) => {
      const room = x - labels[index].x - (text.length + labels[index].text.length) * 3;
      expect(room).toBeGreaterThan(0);
    });
  });

  it('grows from the right from right to left', () => {
    const drawing = drawBars(chartData([10, 20]), chartFrame({ isRtl: true }));
    const [one, two] = barsOf(drawing);
    expect(one.right).toBe(two.right);
    expect(two.left).toBeLessThan(one.left);
    const name = drawing.texts.find(({ text }) => text === 'p1');
    expect(name).toMatchObject({ anchor: 'left' });
    expect(name?.x).toBeGreaterThan(one.right);
  });

  it('is empty without a box', () => {
    expect(drawBars(chartData([1]), chartFrame({ width: 0 })).marks).toEqual([]);
  });
});
