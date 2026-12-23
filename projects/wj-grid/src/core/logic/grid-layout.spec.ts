import { layoutFor } from './grid-layout';

describe('layoutFor (#328, D2)', () => {
  it.each([
    ['below cardBelow', 39.9, 40, 'cards'],
    ['at cardBelow', 40, 40, 'table'],
    ['above cardBelow', 40.1, 40, 'table'],
    ['before the first measure', Infinity, 40, 'table'],
    ['without cardBelow', 10, undefined, 'table'],
  ] as const)('%s: a grid %s rem wide, cardBelow %s, is %s', (_, width, cardBelow, layout) => {
    expect(layoutFor(width, cardBelow)).toBe(layout);
  });
});
