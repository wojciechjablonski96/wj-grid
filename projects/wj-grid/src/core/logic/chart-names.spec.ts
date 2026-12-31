import { distinctNames, sharedParts, withoutParts } from './chart-names';

describe('the names of a chart (#891)', () => {
  it.each([
    [
      [
        ['2025', 'Q1'],
        ['2025', 'Q2'],
      ],
      1,
    ],
    [
      [
        ['2025', 'Q1'],
        ['2026', 'Q1'],
      ],
      0,
    ],
    [[['2025', 'Q1'], ['2026', 'Total'], ['Total']], 0],
    [
      [
        ['A', 'B', 'x'],
        ['A', 'B', 'y'],
        ['A', 'C'],
      ],
      1,
    ],
    [[['Sales'], ['Costs']], 0],
    [[], 0],
  ])('of %j share %i parts at the front', (names, count) => {
    expect(sharedParts(names)).toBe(count);
  });

  it('never share the last part: a name is not empty', () => {
    expect(sharedParts([['2025', 'Q1']])).toBe(1);
    expect(sharedParts([['Sales'], ['Sales']])).toBe(0);
    expect(sharedParts([['A'], ['A', 'x']])).toBe(0);
  });

  it('lose the shared parts, and never all, when a name got shorter later', () => {
    expect(withoutParts(['2025', 'Q1'], 1)).toEqual(['Q1']);
    expect(withoutParts(['Q1'], 1)).toEqual(['Q1']);
  });

  it('get a number when two are the same', () => {
    expect(distinctNames([['Rossi'], ['Verdi'], ['Rossi']])).toEqual([
      ['Rossi (1)'],
      ['Verdi'],
      ['Rossi (2)'],
    ]);
  });

  it('never get a number that makes them the same as another', () => {
    expect(distinctNames([['Rossi'], ['Rossi'], ['Rossi (1)']])).toEqual([
      ['Rossi (2)'],
      ['Rossi (3)'],
      ['Rossi (1)'],
    ]);
  });

  it('are the same only when all their parts are', () => {
    const names = [
      ['A', 'x'],
      ['B', 'x'],
      ['A', 'x'],
    ];
    expect(distinctNames(names)).toEqual([
      ['A', 'x (1)'],
      ['B', 'x'],
      ['A', 'x (2)'],
    ]);
  });
});
