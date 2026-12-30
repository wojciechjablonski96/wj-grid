import { DragConditions, hasSameConditions } from './drag-conditions';

const START: DragConditions = {
  innerWidth: 400,
  rootFontSize: 16,
  placements: [
    { target: null, previous: null, next: 'age' },
    { target: { anchorId: 'age', side: 'after' }, previous: 'age', next: null },
  ],
  columns: new Map([
    ['name', { side: 'none', width: 10 }],
    ['age', { side: 'none', width: 6 }],
  ]),
};

function withColumns(...columns: [string, 'none' | 'start', number][]): DragConditions {
  return {
    ...START,
    columns: new Map(columns.map(([id, side, width]) => [id, { side, width }])),
  };
}

describe('hasSameConditions (#857, D2)', () => {
  it('compares places by what they say, and columns by their id', () => {
    const now: DragConditions = {
      ...withColumns(['age', 'none', 6], ['name', 'none', 10]),
      placements: START.placements.map((placement) => ({
        ...placement,
        target: placement.target && { ...placement.target },
      })),
    };

    expect(hasSameConditions(START, now)).toBe(true);
  });

  it('does not count the step a flexible width is rounded by', () => {
    const step = 1 / 64;
    const now = withColumns(['age', 'none', 6 - step], ['name', 'none', 10 + step]);

    expect(hasSameConditions(START, now)).toBe(true);
  });

  it.each<[string, DragConditions]>([
    ['the width of the grid', { ...START, innerWidth: 384 }],
    ['the root font', { ...START, rootFontSize: 20 }],
    ['the number of places', { ...START, placements: START.placements.slice(1) }],
    [
      'a neighbour of a place',
      { ...START, placements: [START.placements[0], { ...START.placements[1], next: 'id' }] },
    ],
    [
      'the target of a place',
      {
        ...START,
        placements: [
          START.placements[0],
          { ...START.placements[1], target: { anchorId: 'age', side: 'before' } },
        ],
      },
    ],
    ['the side of a column', withColumns(['name', 'start', 10], ['age', 'none', 6])],
    ['the width of a column', withColumns(['name', 'none', 10.1], ['age', 'none', 6])],
    ['which columns are shown', withColumns(['name', 'none', 10], ['id', 'none', 6])],
    ['how many columns are shown', withColumns(['name', 'none', 10])],
  ])('sees a change of %s', (_, now) => {
    expect(hasSameConditions(START, now)).toBe(false);
  });
});
