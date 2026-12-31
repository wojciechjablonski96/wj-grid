import type { ChartData, ChartSeries } from './chart-data';
import type { ChartFrame } from './chart-shapes';

/** A box to draw in, where a letter is 6 px wide. */
export function chartFrame(change: Partial<ChartFrame> = {}): ChartFrame {
  const measure = (text: string) => text.length * 6;
  return {
    width: 600,
    height: 300,
    rem: 16,
    fontSize: 12,
    isRtl: false,
    locale: 'en',
    measure,
    ...change,
  };
}

/** Places "p1", "p2" with these numbers, a list for each series. */
export function chartData(...lists: readonly (readonly (number | null)[])[]): ChartData {
  return {
    placeCount: lists[0]?.length ?? 0,
    placeName: (place) => [`p${place + 1}`],
    placeIndex: (place) => place,
    series: lists.map((numbers, index) => seriesOf(numbers, index)),
    shared: [],
    goneRows: 0,
    goneColumns: 0,
  };
}

function seriesOf(numbers: readonly (number | null)[], index: number): ChartSeries {
  const textAt = (place: number) => `${numbers[place] ?? ''}`;
  return { index, name: [`s${index + 1}`], numbers, hasWrong: false, textAt };
}

export interface Extent {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Whether all of a mark can be seen. */
export function isInBox(
  { left, right, top, bottom }: Extent,
  { width, height }: Pick<ChartFrame, 'width' | 'height'>,
): boolean {
  return left >= 0 && right <= width && top >= 0 && bottom <= height;
}

/** Where the lines of a path that go from side to side are, from the top. */
export function heightsOf(path: string): number[] {
  return [...path.matchAll(/M[-\d.]+[ ,]([-\d.]+)H/g)].map(([, y]) => Number(y));
}

/** The box around each part of a path that has no arcs. */
export function extentsOf(path: string): Extent[] {
  return path
    .split('M')
    .slice(1)
    .map((part) => {
      const numbers = (part.match(/-?[\d.]+/g) ?? []).map(Number);
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      return {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      };
    });
}
