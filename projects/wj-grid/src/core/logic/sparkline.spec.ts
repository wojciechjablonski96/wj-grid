import type { WjGridSparklineType } from '../model/wj-grid-sparkline';
import { type SparklineShape, sparklinePaths } from './sparkline';

const draw = (
  type: WjGridSparklineType,
  values: readonly unknown[] | null | undefined,
  ends: Omit<SparklineShape, 'type'> = {},
) => sparklinePaths(values as readonly number[], { type, ...ends });

const line = (values: readonly unknown[], ends = {}) => draw('line', values, ends).stroke;
const columns = (values: readonly unknown[], ends = {}) => draw('columns', values, ends).fill;

describe('sparklinePaths (#890)', () => {
  describe('a line', () => {
    it('goes through the middle of each place, from the lowest to the highest number', () => {
      expect(line([0, 10])).toBe('M25 100L75 0');
      expect(line([2, 4, 3, 2])).toBe('M12.5 100L37.5 0L62.5 50L87.5 100');
    });

    it('has no fill', () => {
      expect(draw('line', [1, 2]).fill).toBe('');
    });

    it('has a gap for each blank, which keeps its place', () => {
      expect(line([0, 10, null, 10, 0])).toBe('M10 100L30 0M70 0L90 100');
      for (const blank of [undefined, Number.NaN, Infinity, -Infinity, '7']) {
        expect(line([0, 10, blank, 10, 0])).toBe('M10 100L30 0M70 0L90 100');
      }
    });

    it('has a dash of half a place for a number between two blanks', () => {
      expect(line([0, 10, null, 10, null])).toBe('M10 100L30 0M65 0L75 0');
    });

    it('is a dash at half the height for one number', () => {
      expect(line([7])).toBe('M25 50L75 50');
      expect(line([null, 7])).toBe('M62.5 50L87.5 50');
    });

    it('is flat at half the height when all the numbers are the same', () => {
      expect(line([7, 7])).toBe('M25 50L75 50');
      expect(line([0, 0])).toBe('M25 50L75 50');
    });

    it('takes negative numbers as the others', () => {
      expect(line([-10, 10, 0])).toBe('M16.67 100L50 0L83.33 50');
    });

    it('takes very small and very big numbers', () => {
      expect(line([1e-12, 2e-12])).toBe('M25 100L75 0');
      expect(line([0, 1e300])).toBe('M25 100L75 0');
    });
  });

  describe('the ends that the app gives', () => {
    it('are the ends of the scale', () => {
      expect(line([20, 40], { min: 0, max: 100 })).toBe('M25 80L75 60');
    });

    it('put equal numbers at their place', () => {
      expect(line([20, 20], { min: 0, max: 100 })).toBe('M25 80L75 80');
      expect(line([20], { min: 0, max: 100 })).toBe('M25 80L75 80');
    });

    it('leave the other end to the series when there is only one', () => {
      expect(line([5, 10], { min: 0 })).toBe('M25 50L75 0');
      expect(line([0, 5], { max: 10 })).toBe('M25 100L75 50');
    });

    it('hold a number out of them at the edge', () => {
      expect(line([-50, 500], { min: 0, max: 100 })).toBe('M25 100L75 0');
    });

    it('are dropped, both, when they leave no space', () => {
      const own = line([0, 10]);
      expect(line([0, 10], { min: 5, max: 5 })).toBe(own);
      expect(line([0, 10], { min: 9, max: 3 })).toBe(own);
      expect(line([3, 8], { min: 10 })).toBe(own);
    });

    it('count as not given when they are no finite numbers', () => {
      const own = line([0, 10]);
      expect(line([0, 10], { min: Infinity, max: -Infinity })).toBe(own);
      expect(line([0, 10], { min: Number.NaN, max: 10 })).toBe(own);
    });
  });

  describe('an area', () => {
    it('is a line, and a wash down to zero', () => {
      expect(draw('area', [5, 10])).toEqual({
        stroke: 'M25 50L75 0',
        fill: 'M25 50L75 0L75 100L25 100Z',
      });
    });

    it('has its wash up to zero under negative numbers', () => {
      expect(draw('area', [-5, -10]).fill).toBe('M25 50L75 100L75 0L25 0Z');
    });

    it('has a wash for each run, and under a dash', () => {
      expect(draw('area', [10, 10, null, 10, null]).fill).toBe(
        'M10 0L30 0L30 100L10 100ZM65 0L75 0L75 100L65 100Z',
      );
    });

    it('is flat at its place when all the numbers are the same, at the bottom for zeros', () => {
      expect(draw('area', [7, 7]).stroke).toBe('M25 0L75 0');
      expect(draw('area', [0, 0]).stroke).toBe('M25 100L75 100');
    });
  });

  describe('columns', () => {
    it('stand on zero, each four fifths of its place wide', () => {
      expect(columns([5, 10])).toBe('M5 100h40V50h-40ZM55 100h40V0h-40Z');
    });

    it('have no line', () => {
      expect(draw('columns', [1, 2]).stroke).toBe('');
    });

    it('hang from zero for negative numbers', () => {
      expect(columns([10, -10])).toBe('M5 50h40V0h-40ZM55 50h40V100h-40Z');
      expect(columns([-10, -5])).toBe('M5 0h40V100h-40ZM55 0h40V50h-40Z');
    });

    it('have an empty place for a blank, and one twentieth of the height for a zero', () => {
      expect(columns([null, 10])).toBe('M55 100h40V0h-40Z');
      expect(columns([0, 10])).toBe('M5 100h40V95h-40ZM55 100h40V0h-40Z');
    });

    it('are never lower than that, on their own side of zero', () => {
      expect(columns([1, 1000])).toBe('M5 100h40V95h-40ZM55 100h40V0h-40Z');
      expect(columns([-1, -1000])).toBe('M5 0h40V5h-40ZM55 0h40V100h-40Z');
    });

    it('put a zero under the line when nothing is over it', () => {
      expect(columns([0, -10])).toBe('M5 0h40V5h-40ZM55 0h40V100h-40Z');
    });

    it('are all low when there are only zeros', () => {
      expect(columns([0, 0])).toBe('M5 100h40V95h-40ZM55 100h40V95h-40Z');
    });

    it('have zero in the scale whatever the app gives', () => {
      expect(columns([50, 100], { min: 50, max: 100 })).toBe('M5 100h40V50h-40ZM55 100h40V0h-40Z');
    });
  });

  it('draws nothing without a number', () => {
    for (const type of ['line', 'area', 'columns'] as const) {
      for (const values of [[], [null, undefined], null, undefined]) {
        expect(draw(type, values, { min: 0, max: 1 })).toEqual({ stroke: '', fill: '' });
      }
    }
  });

  it('reads a long series', () => {
    const many = Array.from({ length: 200_000 }, (_, index) => index);
    expect(line(many).startsWith('M0 100')).toBe(true);
  });
});
