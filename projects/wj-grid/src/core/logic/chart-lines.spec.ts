import { drawLines } from './chart-lines';
import { chartData, chartFrame, extentsOf, isInBox } from './chart-shapes.testing';

const range = (length: number) => Array.from({ length }, (_, index) => index + 1);
const marksOf = (drawing: ReturnType<typeof drawLines>, paint: string) =>
  drawing.marks.filter((mark) => mark.paint === paint);
const labelsOf = (drawing: ReturnType<typeof drawLines>) =>
  drawing.texts.map(({ text }) => text).filter((text) => !text.startsWith('p'));

describe('drawLines (#891)', () => {
  it('has one line through the numbers, without markers', () => {
    const drawing = drawLines(chartData([10, 30, 20]), chartFrame());
    const [line] = marksOf(drawing, 'line');
    expect(line.path.match(/[ML]/g)).toEqual(['M', 'L', 'L']);
    expect(marksOf(drawing, 'fill')).toEqual([]);
  });

  it('has a gap at a blank, and a marker for a number alone', () => {
    const drawing = drawLines(chartData([1, 2, null, 3, null, 4, 5]), chartFrame());
    expect(extentsOf(marksOf(drawing, 'line')[0].path)).toHaveLength(2);
    expect(extentsOf(marksOf(drawing, 'fill')[0].path)).toHaveLength(1);
  });

  it('has only a marker for one place', () => {
    const drawing = drawLines(chartData([5]), chartFrame());
    expect(marksOf(drawing, 'line')).toEqual([]);
    expect(extentsOf(marksOf(drawing, 'fill')[0].path)).toHaveLength(1);
  });

  it('has markers of different shapes with two lines, about one every rem', () => {
    const drawing = drawLines(chartData(range(500), range(500)), chartFrame());
    const [first, second] = marksOf(drawing, 'fill');
    const count = extentsOf(first.path).length;
    expect(count).toBeGreaterThan(25);
    expect(count).toBeLessThan(40);
    expect(second.path).not.toBe(first.path);
  });

  it('has a marker at each place when there is room', () => {
    const drawing = drawLines(chartData([1, 2, 3], [3, 2, 1]), chartFrame());
    expect(extentsOf(marksOf(drawing, 'fill')[0].path)).toHaveLength(3);
  });

  it('has zero in its scale only when the numbers are near it', () => {
    expect(labelsOf(drawLines(chartData([90, 100]), chartFrame()))).not.toContain('0');
    expect(labelsOf(drawLines(chartData([10, 100]), chartFrame()))).toContain('0');
  });

  it('has a place for each pixel at most', () => {
    const { shownPlaces } = drawLines(chartData(range(5000)), chartFrame());
    expect(shownPlaces).toBeGreaterThan(500);
    expect(shownPlaces).toBeLessThanOrEqual(600);
  });

  it.each([
    ['many places', 5000],
    ['two', 2],
  ])('keeps the markers in the box with %s, at each width', (_, places) => {
    // Six lines, as each has a marker of another shape.
    const data = chartData(...range(6).map((first) => range(places).map((n) => n * first)));
    [150, 200, 600, 1200].forEach((width) => {
      const drawing = drawLines(data, chartFrame({ width }));
      const extents = drawing.marks.flatMap(({ path }) => extentsOf(path));
      expect(extents.length).toBeGreaterThan(0);
      extents.forEach((extent) => expect(isInBox(extent, drawing)).toBe(true));
    });
  });

  it('starts at the right from right to left', () => {
    const drawing = drawLines(chartData([1, 2]), chartFrame({ isRtl: true }));
    const [from, to] = [...marksOf(drawing, 'line')[0].path.matchAll(/[ML]([\d.]+)/g)];
    expect(Number(from[1])).toBeGreaterThan(Number(to[1]));
  });
});
