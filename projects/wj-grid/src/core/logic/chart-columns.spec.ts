import { drawColumns } from './chart-columns';
import { chartData, chartFrame, extentsOf, heightsOf, isInBox } from './chart-shapes.testing';

const columnsOf = (drawing: ReturnType<typeof drawColumns>, mark = 0) =>
  extentsOf(drawing.marks[mark].path);

describe('drawColumns (#891)', () => {
  it('has a column for each number, as high as it is large', () => {
    const [one, two] = columnsOf(drawColumns(chartData([10, 20]), chartFrame()));
    expect(one.bottom).toBe(two.bottom);
    expect(two.bottom - two.top).toBeCloseTo(2 * (one.bottom - one.top), 0);
    expect(one.right).toBeLessThan(two.left);
  });

  it('has none for a blank', () => {
    expect(columnsOf(drawColumns(chartData([10, null, 20]), chartFrame()))).toHaveLength(2);
  });

  it('lets negative numbers hang from zero', () => {
    const [up, down] = columnsOf(drawColumns(chartData([10, -10]), chartFrame()));
    expect(down.top).toBe(up.bottom);
    expect(down.bottom).toBeGreaterThan(down.top);
  });

  it('has a line for each number of its axis, and one more at zero', () => {
    const drawing = drawColumns(chartData([10, -10]), chartFrame());
    const [up] = columnsOf(drawing);
    const labels = drawing.texts.filter(({ text }) => !text.startsWith('p'));
    const lines = heightsOf(drawing.grid);
    expect(lines).toHaveLength(labels.length);
    lines.forEach((y, index) => expect(Math.abs(y - labels[index].y)).toBeLessThanOrEqual(1));
    expect(heightsOf(drawing.zeroLine)).toHaveLength(1);
    expect(Math.abs(heightsOf(drawing.zeroLine)[0] - up.bottom)).toBeLessThanOrEqual(1);
  });

  it('does not throw on a page whose letters have no size', () => {
    expect(() => drawColumns(chartData([1, 2]), chartFrame({ rem: 0 }))).not.toThrow();
  });

  it('has the series of a place side by side, 2 px apart', () => {
    const drawing = drawColumns(chartData([10, 20], [30, 40]), chartFrame());
    expect(drawing.marks.map(({ color }) => color)).toEqual([0, 1]);
    const [first] = columnsOf(drawing, 0);
    const [second] = columnsOf(drawing, 1);
    expect(second.left - first.right).toBeCloseTo(2, 1);
  });

  it('has a quarter of the room between the places, so that one sees what belongs together', () => {
    const numbers = Array.from({ length: 12 }, () => 1);
    const drawing = drawColumns(chartData(numbers, numbers), chartFrame());
    const [, next] = columnsOf(drawing, 0);
    const [last] = columnsOf(drawing, 1);
    expect(next.left - last.right).toBeCloseTo(drawing.bands[0].width / 4, 0);
  });

  it('keeps the colour of a series when one before it is gone', () => {
    const data = chartData([1], [2]);
    const drawing = drawColumns({ ...data, series: data.series.slice(1) }, chartFrame());
    expect(drawing.marks.map(({ color }) => color)).toEqual([1]);
  });

  it('draws six series at most', () => {
    const lists = Array.from({ length: 9 }, () => [1, 2]);
    expect(drawColumns(chartData(...lists), chartFrame()).marks).toHaveLength(6);
  });

  it('draws the first places that fit, with a scale of these', () => {
    const numbers = Array.from({ length: 300 }, (_, index) => (index < 200 ? 1 : 1000));
    const drawing = drawColumns(chartData(numbers), chartFrame({ width: 300 }));
    expect(drawing.shownPlaces).toBeGreaterThan(20);
    expect(drawing.shownPlaces).toBeLessThan(43);
    expect(drawing.bands).toHaveLength(drawing.shownPlaces);
    expect(drawing.texts.map(({ text }) => text)).toContain('1');
    expect(drawing.texts.map(({ text }) => text)).not.toContain('1K');
  });

  it.each([200, 600, 1200])('keeps all in the box at %i px', (width) => {
    const lists = Array.from({ length: 6 }, () => Array.from({ length: 500 }, (_, i) => i - 250));
    const drawing = drawColumns(chartData(...lists), chartFrame({ width }));
    const extents = drawing.marks.flatMap(({ path }) => extentsOf(path));
    expect(extents.length).toBeGreaterThan(6);
    extents.forEach((extent) => {
      expect(isInBox(extent, drawing)).toBe(true);
      expect(extent.right - extent.left).toBeGreaterThanOrEqual(2.9);
    });
  });

  it('writes the names under the places, and skips some when they are too wide', () => {
    const names = (width: number) =>
      drawColumns(chartData([1, 2, 3, 4, 5, 6]), chartFrame({ width }))
        .texts.map(({ text }) => text)
        .filter((text) => text.startsWith('p'));
    expect(names(600)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
    expect(names(100)).toEqual(['p1', 'p3', 'p5']);
  });

  it('cuts a name at 8 rem', () => {
    const data = { ...chartData([1]), placeName: () => ['x'.repeat(40)] };
    const name = drawColumns(data, chartFrame()).texts.find(({ text }) => text.startsWith('x'));
    expect(name?.text).toBe(`${'x'.repeat(20)}…`);
  });

  it('has no axis of the numbers under 12 rem', () => {
    const texts = (width: number) =>
      drawColumns(chartData([1, 2]), chartFrame({ width })).texts.map(({ text }) => text);
    expect(texts(192)).toContain('0');
    expect(texts(191)).toEqual(['p1', 'p2']);
  });

  it('has the first place and the axis at the right from right to left', () => {
    const drawing = drawColumns(chartData([10, 20]), chartFrame({ isRtl: true }));
    const [first, second] = columnsOf(drawing);
    expect(first.left).toBeGreaterThan(second.right);
    expect(drawing.bands[0].x).toBeGreaterThan(drawing.bands[1].x);
    const zero = drawing.texts.find(({ text }) => text === '0');
    expect(zero).toMatchObject({ anchor: 'left' });
    expect(zero?.x).toBeGreaterThan(first.right);
  });

  it('is empty without a box or without places', () => {
    const empty = { marks: [], texts: [], bands: [], shownPlaces: 0 };
    expect(drawColumns(chartData([1]), chartFrame({ width: 0 }))).toMatchObject(empty);
    expect(drawColumns(chartData([]), chartFrame())).toMatchObject(empty);
  });
});
