import type { ChartLegend } from './chart-legend';
import { type PictureFrame, layOutPicture } from './chart-picture-layout';

const DRAWING = { width: 300, height: 200 };
const MARK = 'M0 0H12V12H0Z';

/** A letter is 6 px wide, one of the title 8; a line of text is 18 px high. */
function frame(change: Partial<PictureFrame> = {}): PictureFrame {
  return {
    rem: 16,
    fontSize: 12,
    isRtl: false,
    measure: (text) => text.length * 6,
    measureTitle: (text) => text.length * 8,
    ...change,
  };
}

function legendOf(count: number, change: Partial<ChartLegend['items'][number]> = {}): ChartLegend {
  const items = Array.from({ length: count }, (_, color) => ({
    color,
    mark: MARK,
    words: `s${color}`,
    value: '',
    ...change,
  }));
  return { heading: '', items };
}

describe('layOutPicture (#891, D18)', () => {
  const layOut = (legend: ChartLegend, change: Partial<PictureFrame> = {}, title = 'Shops') =>
    layOutPicture({ title, legend }, DRAWING, frame(change));

  it('has the title, the heading, the legend and the drawing, one under the other', () => {
    const { texts, marks, drawing, width, height } = layOut({ ...legendOf(1), heading: '2025' });
    expect(texts.map(({ text }) => text)).toEqual(['Shops', '2025', 's0']);
    expect(texts.map(({ isTitle }) => isTitle)).toEqual([true, false, false]);
    const heights = texts.map(({ y }) => y);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(marks[0].y + marks[0].size / 2).toBeCloseTo(heights[2]);
    expect(drawing.y).toBeGreaterThan(heights[2] + 6);
    expect(width).toBe(332);
    expect(height).toBe(drawing.y + 200 + 16);
  });

  it('has as many series in a row as there is room for', () => {
    // Two columns of 8 rem, and 1 rem between them.
    const { marks } = layOut(legendOf(3));
    expect(marks.map(({ x }) => x)).toEqual([16, 174, 16]);
    expect(marks[0].y).toBe(marks[1].y);
    expect(marks[2].y).toBeGreaterThan(marks[0].y);
  });

  it('writes a long name in more lines, and the value under them', () => {
    const { texts, marks } = layOut(
      legendOf(3, { words: 'The sales of all the shops', value: '7' }),
    );
    const first = texts.filter(({ isTitle }) => !isTitle).slice(0, 3);
    expect(first.map(({ text }) => text)).toEqual(['The sales of all the', 'shops', '7']);
    expect(first[2].y - first[1].y).toBe(18);
    // The next row is under the highest one before it.
    expect(marks[2].y).toBeGreaterThan(first[2].y);
  });

  it('writes a long title in more lines', () => {
    const { texts } = layOut(legendOf(1), {}, 'The sales of all the shops of the north in 2025');
    expect(texts.filter(({ isTitle }) => isTitle)).toHaveLength(2);
  });

  it('starts at the right when it is read from there', () => {
    const { texts, marks, width } = layOut(legendOf(2), { isRtl: true });
    expect(texts.every(({ anchor }) => anchor === 'right')).toBe(true);
    expect(texts[0].x).toBe(width - 16);
    expect(marks[0].x + marks[0].size).toBe(width - 16);
    expect(marks[1].x).toBeLessThan(marks[0].x);
  });

  it('has a column in a drawing that is narrower than one', () => {
    const { marks } = layOutPicture(
      { title: '', legend: legendOf(2) },
      { width: 60, height: 60 },
      frame(),
    );
    expect(marks.map(({ x }) => x)).toEqual([16, 16]);
  });
});
