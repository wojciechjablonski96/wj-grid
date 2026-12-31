import { paperOf } from './pdf-paper';

const inMm = ({ width, height, margin }: ReturnType<typeof paperOf>): readonly number[] =>
  [width, height, margin].map((size) => Math.round((size / 72) * 254) / 10);

describe('the paper of a PDF', () => {
  it('has the sizes by name', () => {
    expect(inMm(paperOf('a4', false, 12))).toEqual([210, 297, 12]);
    expect(inMm(paperOf('letter', false, 0))).toEqual([215.9, 279.4, 0]);
  });

  it('has its longer side as the width when it lies', () => {
    expect(inMm(paperOf('a4', true, 12))).toEqual([297, 210, 12]);
    expect(inMm(paperOf({ width: 600, height: 300 }, true, 12))).toEqual([600, 300, 12]);
  });

  it('is as the app says otherwise, also wider than high', () => {
    expect(inMm(paperOf({ width: 600, height: 300 }, false, 5))).toEqual([600, 300, 5]);
  });

  it('may be as small as 50 mm between the margins', () => {
    expect(inMm(paperOf({ width: 60, height: 60 }, false, 5))).toEqual([60, 60, 5]);
  });

  it('refuses a name that it does not know, from an app without types', () => {
    expect(() => paperOf('a3' as 'a4', false, 12)).toThrow('wj-grid: there is no paper "a3"');
  });

  it.each([
    ['no number', { width: NaN, height: 100 }, 5, 'sizes in mm'],
    ['no end', { width: 100, height: Infinity }, 5, 'sizes in mm'],
    ['a margin below 0', { width: 100, height: 100 }, -1, 'sizes in mm'],
    ['a side too long', { width: 5081, height: 100 }, 5, 'over 5080 mm'],
    ['no room across', { width: 59, height: 100 }, 5, 'less than 50 mm'],
    ['no room down', { width: 100, height: 59 }, 5, 'less than 50 mm'],
  ])('refuses %s', (_, paper, margin, message) => {
    expect(() => paperOf(paper, false, margin)).toThrow(RangeError);
    expect(() => paperOf(paper, false, margin)).toThrow(message);
  });
});
