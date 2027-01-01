import type { WjGridPin } from '../model/wj-grid-column-base';
import {
  MoveGroups,
  MoveUnit,
  Placement,
  isArranged,
  legalPlacements,
  limitGroup,
  moveBlock,
  nearestPlacement,
  originOf,
  regather,
  slotOf,
  unitIds,
} from './column-moves';
import type { HeaderBounds, MoveTarget } from './column-order';

/** Ids as one string per letter, so the tables stay readable: 'ABC' is ['A', 'B', 'C']. */
function ids(letters: string): string[] {
  return letters.split('');
}

/**
 * The groups of the declared columns `columns`: `chains` gives a column's chain as dotted group
 * ids, outermost first ('o.i'); `kept` lists the kept groups, comma separated.
 */
function groupsOf(columns: string, chains: Record<string, string> = {}, kept = ''): MoveGroups {
  return {
    chains: new Map(ids(columns).map((id) => [id, chains[id]?.split('.') ?? []])),
    kept: new Set(kept ? kept.split(',') : []),
  };
}

const NO_SIDES: ReadonlyMap<string, WjGridPin> = new Map();

const column = (id: string): MoveUnit => ({ kind: 'column', id });

/** The targets of the placements, in order. */
function targets(placements: readonly Placement[]): (MoveTarget | null)[] {
  return placements.map((placement) => placement.target);
}

const before = (anchorId: string): MoveTarget => ({ anchorId, side: 'before' });
const after = (anchorId: string): MoveTarget => ({ anchorId, side: 'after' });

describe('originOf', () => {
  it('is the column, or the group unit origin', () => {
    expect(originOf(column('A'))).toBe('A');
    expect(originOf({ kind: 'group', groupId: 'g', originId: 'B' })).toBe('B');
  });
});

describe('moveBlock', () => {
  const order = ids('ABCDE');

  it('moves the ids together, in their order, next to the anchor', () => {
    expect(moveBlock(order, ids('CB'), after('D'))).toEqual(ids('ADBCE'));
    expect(moveBlock(order, ids('DE'), before('A'))).toEqual(ids('DEABC'));
  });

  it('returns the order itself when nothing changes or the move is not possible', () => {
    expect(moveBlock(order, ids('BC'), after('A'))).toBe(order);
    expect(moveBlock(order, ids('BC'), before('C'))).toBe(order);
    expect(moveBlock(order, ids('BC'), before('X'))).toBe(order);
    expect(moveBlock(order, ids('XY'), before('A'))).toBe(order);
  });
});

describe('isArranged', () => {
  const groups = groupsOf('ABCD', { B: 'g', C: 'g' }, 'g');

  it('holds when each kept group is one run', () => {
    expect(isArranged(ids('ABCD'), groups, NO_SIDES)).toBe(true);
    expect(isArranged(ids('BACD'), groups, NO_SIDES)).toBe(false);
  });

  it('ignores unknown ids and plain groups', () => {
    expect(isArranged(ids('ABZCD'), groups, NO_SIDES)).toBe(true);
    expect(isArranged(ids('BACD'), groupsOf('ABCD', { B: 'g', C: 'g' }), NO_SIDES)).toBe(true);
  });

  it('checks each pin side apart', () => {
    const sides = new Map<string, WjGridPin>([['C', 'end']]);

    expect(isArranged(ids('BADC'), groups, sides)).toBe(true);
  });
});

describe('regather', () => {
  const cases: [string, string, Record<string, string>, string, string][] = [
    ['keeps the longest run', 'BADCE', { B: 'g', C: 'g', D: 'g' }, 'g', 'ABDCE'],
    ['keeps the earliest run on a tie', 'BAC', { B: 'g', C: 'g' }, 'g', 'BCA'],
    [
      'gathers nested kept groups, inner first',
      'DAEFBC',
      { B: 'o', C: 'o', D: 'o.i', E: 'o.i', F: 'o.i' },
      'o,i',
      'ADEFBC',
    ],
    ['leaves unknown ids where they are', 'BZAC', { B: 'g', C: 'g' }, 'g', 'BZCA'],
    ['leaves plain groups split', 'BAC', { B: 'g', C: 'g' }, '', 'BAC'],
  ];

  it.each(cases)('%s', (_, order, chains, kept, expected) => {
    const groups = groupsOf('ABCDEF', chains, kept);

    expect(regather(ids(order), groups, NO_SIDES)).toEqual(ids(expected));
  });

  it("keeps each side's slots", () => {
    const sides = new Map<string, WjGridPin>([['P', 'start']]);
    const groups = groupsOf('ABCP', { B: 'g', C: 'g' }, 'g');

    expect(regather(ids('BPAC'), groups, sides)).toEqual(ids('BPCA'));
  });

  it('returns its input when nothing is split', () => {
    const order = ids('ABCD');

    expect(regather(order, groupsOf('ABCD', { B: 'g', C: 'g' }, 'g'), NO_SIDES)).toBe(order);
    expect(regather(order, groupsOf('ABCD'), NO_SIDES)).toBe(order);
  });
});

describe('unitIds', () => {
  const order = ids('ABCDE');
  const groups = groupsOf('ABCDE', { B: 'g', C: 'g', D: 'g' }, 'g');
  const unit: MoveUnit = { kind: 'group', groupId: 'g', originId: 'B' };

  it('is the column itself for a column unit', () => {
    expect(unitIds(column('C'), order, groups, NO_SIDES, new Set(order))).toEqual(['C']);
  });

  it("is the group's run over the origin, hidden members inside and at its edges", () => {
    expect(unitIds(unit, order, groups, NO_SIDES, new Set(ids('ABDE')))).toEqual(ids('BCD'));
    expect(unitIds(unit, order, groups, NO_SIDES, new Set(ids('ABCE')))).toEqual(ids('BCD'));
  });

  it('leaves hidden columns of other groups where they are', () => {
    const split = groupsOf('ABCDE', { B: 'g', D: 'g' });

    expect(unitIds(unit, order, split, NO_SIDES, new Set(ids('ABDE')))).toEqual(ids('BD'));
  });

  it('is empty when the origin is not shown or not in the group', () => {
    expect(unitIds(unit, order, groups, NO_SIDES, new Set(ids('ACDE')))).toEqual([]);
    const outside: MoveUnit = { kind: 'group', groupId: 'g', originId: 'A' };
    expect(unitIds(outside, order, groups, NO_SIDES, new Set(order))).toEqual([]);
  });
});

describe('legalPlacements', () => {
  function placementsOf(
    order: string,
    id: string,
    groups: MoveGroups,
    shown = order,
    sides = NO_SIDES,
  ): (MoveTarget | null)[] {
    return targets(legalPlacements(ids(order), column(id), groups, sides, new Set(ids(shown))));
  }

  describe('the #262 worked example: A, B hidden, C; no groups', () => {
    const groups = groupsOf('ABC');

    it('gives the same targets as the old shown steps, in both directions', () => {
      expect(placementsOf('ABC', 'C', groups, 'AC')).toEqual([before('A'), null]);
      expect(placementsOf('ABC', 'A', groups, 'AC')).toEqual([null, after('C')]);
    });
  });

  describe('one kept group B C D', () => {
    const groups = groupsOf('ABCDE', { B: 'g', C: 'g', D: 'g' }, 'g');

    it('lets an outside column cross it in one placement', () => {
      expect(placementsOf('ABCDE', 'A', groups)).toEqual([null, after('D'), after('E')]);
      expect(placementsOf('ABCDE', 'E', groups)).toEqual([before('A'), before('B'), null]);
    });

    it('stops a member at its edges', () => {
      expect(placementsOf('ABCDE', 'C', groups)).toEqual([before('B'), null, after('D')]);
    });

    it('describes each placement by its shown neighbours', () => {
      const placements = legalPlacements(
        ids('ABCDE'),
        column('A'),
        groups,
        NO_SIDES,
        new Set(ids('ABCDE')),
      );

      expect(placements.map(({ previous, next }) => [previous, next])).toEqual([
        [null, 'B'],
        ['D', 'E'],
        ['E', null],
      ]);
    });
  });

  describe('nested groups: o over B C D, i over C D', () => {
    const chains = { B: 'o', C: 'o.i', D: 'o.i' };

    it('kept outer, plain inner: a member moves anywhere inside o', () => {
      const groups = groupsOf('ABCDE', chains, 'o');

      expect(placementsOf('ABCDE', 'A', groups)).toEqual([null, after('D'), after('E')]);
      expect(placementsOf('ABCDE', 'C', groups)).toEqual([before('B'), null, after('D')]);
    });

    it('plain outer, kept inner: an outside column enters o but never splits i', () => {
      const groups = groupsOf('ABCDE', chains, 'i');

      expect(placementsOf('ABCDE', 'A', groups)).toEqual([
        null,
        after('B'),
        after('D'),
        after('E'),
      ]);
      expect(placementsOf('ABCDE', 'C', groups)).toEqual([null, after('D')]);
    });

    it('both kept: a member of o only moves inside o, around i', () => {
      const groups = groupsOf('ABCDE', chains, 'o,i');

      expect(placementsOf('ABCDE', 'C', groups)).toEqual([null, after('D')]);
      expect(placementsOf('ABCDE', 'B', groups)).toEqual([null, after('D')]);
    });
  });

  it('two kept groups side by side: crosses each in one placement, never splits them', () => {
    const groups = groupsOf('ABCDE', { A: 'g', B: 'g', C: 'h', D: 'h' }, 'g,h');

    expect(placementsOf('ABCDE', 'E', groups)).toEqual([before('A'), before('C'), null]);
    expect(placementsOf('ABCDE', 'B', groups)).toEqual([before('A'), null]);
  });

  it("lands an outside column before a hidden member at a kept group's edge", () => {
    const groups = groupsOf('ABCD', { B: 'g', C: 'g' }, 'g');

    expect(placementsOf('ABCD', 'D', groups, 'ACD')).toEqual([before('A'), after('A'), null]);
  });

  describe('a gap whose only legal place is among its hidden columns (#987)', () => {
    it('crosses a kept group whose last column is hidden, at the end of the side', () => {
      const groups = groupsOf('ABC', { B: 'g', C: 'g' }, 'g');

      expect(placementsOf('ABC', 'A', groups, 'AB')).toEqual([null, after('C')]);
    });

    it('crosses a kept group whose first column is hidden, at the start of the side', () => {
      const groups = groupsOf('ABC', { A: 'g', B: 'g' }, 'g');

      expect(placementsOf('ABC', 'C', groups, 'BC')).toEqual([before('A'), null]);
    });

    it('goes between two kept groups whose edges there are hidden', () => {
      const groups = groupsOf('ABCDE', { B: 'g', C: 'g', D: 'h', E: 'h' }, 'g,h');

      expect(placementsOf('ABCDE', 'A', groups, 'ABE')).toEqual([null, after('C'), after('E')]);
    });

    it('never lands next to a hidden column of another side', () => {
      const groups = groupsOf('CABD', { A: 'g', B: 'g' }, 'g');
      const sides = new Map<string, WjGridPin>([['C', 'end']]);

      expect(placementsOf('CABD', 'D', groups, 'BD', sides)).toEqual([before('A'), null]);
    });
  });

  it('ignores unknown ids', () => {
    const groups = groupsOf('ABCD', { B: 'g', C: 'g' }, 'g');

    expect(placementsOf('AZBCD', 'A', groups, 'ABCD')).toEqual([null, after('C'), after('D')]);
  });

  it('keeps a pinned member on its side, and the rest of the group on theirs', () => {
    const groups = groupsOf('ABCD', { B: 'g', C: 'g', D: 'g' }, 'g');
    const sides = new Map<string, WjGridPin>([['D', 'end']]);

    expect(placementsOf('ABCD', 'C', groups, 'ABCD', sides)).toEqual([before('B'), null]);
    expect(placementsOf('ABCD', 'D', groups, 'ABCD', sides)).toEqual([null]);
  });

  it('moves a group unit as one block', () => {
    const groups = groupsOf('ABCDE', { B: 'g', C: 'g' }, 'g');
    const unit: MoveUnit = { kind: 'group', groupId: 'g', originId: 'C' };
    const order = ids('ABCDE');

    expect(targets(legalPlacements(order, unit, groups, NO_SIDES, new Set(order)))).toEqual([
      before('A'),
      null,
      after('D'),
      after('E'),
    ]);
  });

  it('is empty for a column that is not shown', () => {
    expect(placementsOf('ABC', 'B', groupsOf('ABC'), 'AC')).toEqual([]);
  });
});

describe('limitGroup', () => {
  const groups = groupsOf('ABCDE', { B: 'g', C: 'g', D: 'g' }, 'g');
  const order = ids('ABCDE');
  const shown = new Set(order);
  const limit = (id: string, direction: 'start' | 'end', sides = NO_SIDES) =>
    limitGroup(column(id), direction, order, groups, sides, shown);

  it('names the kept group whose edge stops a member', () => {
    expect(limit('D', 'end')).toBe('g');
    expect(limit('B', 'start')).toBe('g');
  });

  it("is null inside the group's run, outside any kept group, or at the side's edge", () => {
    expect(limit('C', 'end')).toBeNull();
    expect(limit('A', 'end')).toBeNull();
    expect(limit('E', 'end')).toBeNull();
    expect(limit('D', 'end', new Map<string, WjGridPin>([['E', 'end']]))).toBeNull();
  });

  it("names a group unit's nearest kept ancestor, never its own group", () => {
    const nested = groupsOf('ABCDE', { B: 'o', C: 'o.i', D: 'o.i' }, 'o,i');
    const unit: MoveUnit = { kind: 'group', groupId: 'i', originId: 'C' };

    expect(limitGroup(unit, 'end', order, nested, NO_SIDES, shown)).toBe('o');
    expect(limitGroup({ ...unit, groupId: 'o' }, 'end', order, nested, NO_SIDES, shown)).toBeNull();
  });
});

describe('nearestPlacement', () => {
  // A, B, C side by side, 100 px each, from x = 0 (left to right) or from the right.
  const ltr: HeaderBounds[] = ids('ABC').map((id, index) => ({
    id,
    left: index * 100,
    right: index * 100 + 100,
  }));
  const rtl: HeaderBounds[] = ids('ABC').map((id, index) => ({
    id,
    left: 200 - index * 100,
    right: 300 - index * 100,
  }));
  const order = ids('ABC');
  const placements = legalPlacements(order, column('B'), groupsOf('ABC'), NO_SIDES, new Set(order));

  it.each([
    [-50, before('A')],
    [0, before('A')],
    [50, null],
    [150, null],
    [250, null],
    [300, after('C')],
    [900, after('C')],
  ])('at x %d in left to right takes %o', (x, target) => {
    expect(nearestPlacement(placements, ltr, x, false)?.target).toEqual(target);
  });

  it.each([
    [350, before('A')],
    [150, null],
    [-10, after('C')],
  ])('at x %d in right to left takes %o', (x, target) => {
    expect(nearestPlacement(placements, rtl, x, true)?.target).toEqual(target);
  });

  it('gives a tie to the own place', () => {
    expect(nearestPlacement(placements, ltr, 50, false)?.target).toBeNull();
  });

  it('gives a tie between two other places to the earliest', () => {
    const others = placements.filter((placement) => placement.target !== null);

    expect(nearestPlacement(others, ltr, 150, false)?.target).toEqual(before('A'));
  });

  it('never chooses a placement whose neighbours are not measured', () => {
    const onlyC = ltr.filter((bound) => bound.id === 'C');

    expect(nearestPlacement(placements, onlyC, -50, false)?.target).toEqual(after('C'));
    expect(nearestPlacement(placements, [], 10, false)).toBeNull();
  });
});

describe('slotOf', () => {
  // A 100 px, B 50 px, C 200 px, D 80 px.
  const ltr: HeaderBounds[] = [
    { id: 'A', left: 0, right: 100 },
    { id: 'B', left: 100, right: 150 },
    { id: 'C', left: 150, right: 350 },
    { id: 'D', left: 350, right: 430 },
  ];
  const rtl: HeaderBounds[] = ltr.map(({ id, left, right }) => ({
    id,
    left: 430 - right,
    right: 430 - left,
  }));
  const own: Placement = { target: null, previous: 'A', next: 'C' };
  const towardsEnd: Placement = { target: after('C'), previous: 'C', next: 'D' };
  const towardsStart: Placement = { target: before('A'), previous: null, next: 'A' };
  const last: Placement = { target: after('D'), previous: 'D', next: null };

  it.each([
    ['its own place', own, [100, 150]],
    ['a place towards the end', towardsEnd, [300, 350]],
    ['the first place', towardsStart, [0, 50]],
    ['the last place', last, [380, 430]],
  ])('of a column at %s', (_, placement, [left, right]) => {
    const b = new Set(['B']);
    expect(slotOf(placement, ltr, b, false)).toEqual({ left, right });
    expect(slotOf(placement, rtl, b, true)).toEqual({ left: 430 - right, right: 430 - left });
  });

  it('of a group is as wide as its columns together', () => {
    const group = new Set(['B', 'C']);
    expect(slotOf({ target: null, previous: 'A', next: 'D' }, ltr, group, false)).toEqual({
      left: 100,
      right: 350,
    });
    expect(slotOf(last, ltr, group, false)).toEqual({ left: 180, right: 430 });
  });

  it('is null when the unit or its neighbour is not measured', () => {
    expect(slotOf(own, ltr, new Set(['X']), false)).toBeNull();
    expect(slotOf({ ...last, previous: 'X' }, ltr, new Set(['B']), false)).toBeNull();
  });
});

describe('properties over random orders', () => {
  const declared = ids('ABCDEFGH');
  const groups = groupsOf(
    'ABCDEFGH',
    { B: 'o', C: 'o.i', D: 'o.i', E: 'o', F: 'h', G: 'h' },
    'o,i,h',
  );

  /** A small seeded generator, so a failure repeats. */
  function random(seed: number): () => number {
    let state = seed;
    return () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
  }

  function shuffle(items: readonly string[], next: () => number): string[] {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const other = Math.floor(next() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function sidesOf(next: () => number): ReadonlyMap<string, WjGridPin> {
    const pins: WjGridPin[] = ['start', 'none', 'end'];
    return new Map(declared.map((id) => [id, pins[next() < 0.7 ? 1 : Math.floor(next() * 3)]]));
  }

  it('regather gives an arranged order and is idempotent', () => {
    const next = random(447);
    for (let run = 0; run < 300; run++) {
      const sides = sidesOf(next);
      const arranged = regather(shuffle(declared, next), groups, sides);

      expect(isArranged(arranged, groups, sides)).toBe(true);
      expect(regather(arranged, groups, sides)).toBe(arranged);
      expect([...arranged].sort()).toEqual(declared);
    }
  });

  it('every legal placement leaves the order arranged', () => {
    const next = random(264);
    for (let run = 0; run < 100; run++) {
      const sides = sidesOf(next);
      const order = regather(shuffle(declared, next), groups, sides);
      const shown = new Set(declared.filter(() => next() < 0.8));
      const units: MoveUnit[] = [
        ...declared.map(column),
        ...['o', 'i', 'h'].flatMap((groupId) =>
          declared.map((originId): MoveUnit => ({ kind: 'group', groupId, originId })),
        ),
      ];
      for (const unit of units) {
        const moved = unitIds(unit, order, groups, sides, shown);
        for (const placement of legalPlacements(order, unit, groups, sides, shown)) {
          const result = placement.target ? moveBlock(order, moved, placement.target) : order;

          expect(isArranged(result, groups, sides)).toBe(true);
        }
      }
    }
  });

  it('a gap is offered when some place among its hidden columns is legal (#987)', () => {
    const next = random(987);
    for (let run = 0; run < 100; run++) {
      const sides = sidesOf(next);
      const order = regather(shuffle(declared, next), groups, sides);
      const shown = new Set(declared.filter(() => next() < 0.6));
      for (const id of shown) {
        const side = declared.filter((other) => sides.get(other) === sides.get(id));
        const shownOrder = (result: readonly string[]): string =>
          result.filter((other) => shown.has(other) && side.includes(other)).join('');
        const legal = side
          .flatMap((anchorId) => [before(anchorId), after(anchorId)])
          .map((target) => moveBlock(order, [id], target))
          .filter((result) => isArranged(result, groups, sides));

        const offered = legalPlacements(order, column(id), groups, sides, shown).map(({ target }) =>
          shownOrder(target ? moveBlock(order, [id], target) : order),
        );

        expect(offered).toHaveLength(new Set(offered).size);
        expect(new Set(offered)).toEqual(new Set([order, ...legal].map(shownOrder)));
      }
    }
  });
});

describe('timing', () => {
  it('finds the placements of 30 columns in under 1 ms', () => {
    const declared = Array.from({ length: 30 }, (_, index) => `c${index}`);
    const chains = Object.fromEntries(
      declared.map((id, index) => [id, index % 10 < 4 ? `g${Math.floor(index / 10)}` : '']),
    );
    const groups: MoveGroups = {
      chains: new Map(declared.map((id) => [id, chains[id] ? [chains[id]] : []])),
      kept: new Set(['g0', 'g1', 'g2']),
    };
    const shown = new Set(declared);
    const runs = 100;
    legalPlacements(declared, column('c5'), groups, NO_SIDES, shown);

    // The best of some batches: a busy machine slows some of them, never makes one faster.
    const batches = Array.from({ length: 10 }, () => {
      const start = performance.now();
      for (let run = 0; run < runs; run++) {
        legalPlacements(declared, column(declared[run % 30]), groups, NO_SIDES, shown);
      }
      return (performance.now() - start) / runs;
    });

    expect(Math.min(...batches)).toBeLessThan(1);
  });
});
