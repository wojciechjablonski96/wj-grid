import { visibleRange } from './visible-range';

describe('visibleRange', () => {
  it('starts at the top with the overscan after the rows in view', () => {
    expect(visibleRange(0, 400, 40, 1000, 5)).toEqual({ first: 0, end: 15 });
  });

  it('follows the scroll position, with overscan before and after', () => {
    expect(visibleRange(4000, 400, 40, 1000, 5)).toEqual({ first: 95, end: 115 });
  });

  it('stops at the last row', () => {
    expect(visibleRange(39_600, 400, 40, 1000, 5)).toEqual({ first: 985, end: 1000 });
  });

  it('stays inside the data when the data shrinks under the scroll position', () => {
    expect(visibleRange(39_000, 400, 40, 20, 5)).toEqual({ first: 5, end: 20 });
  });

  it('renders the overscan alone while the viewport is not measured yet', () => {
    expect(visibleRange(0, 0, 40, 1000, 5)).toEqual({ first: 0, end: 5 });
  });

  it('renders nothing without rows', () => {
    expect(visibleRange(0, 400, 40, 0, 5)).toEqual({ first: 0, end: 0 });
  });
});
