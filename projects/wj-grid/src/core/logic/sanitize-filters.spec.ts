import { sanitizeCombinedFilter } from './sanitize-filters';

/* The combined filter in saved data that the app does not control (#787, D6 and D11). */

interface Sanitized {
  readonly filter: unknown;
  readonly dropped: readonly string[];
}

function sanitized(raw: unknown): Sanitized {
  const dropped: string[] = [];
  return { filter: sanitizeCombinedFilter(raw, 'combinedFilter', dropped), dropped };
}

const BLANK = { columnId: 'name', operator: 'blank' };

/** Groups one in the other, the innermost at this level, with one condition. */
function nested(level: number): unknown {
  return level === 1
    ? { join: 'and', items: [BLANK] }
    : { join: 'and', items: [nested(level - 1)] };
}

describe('sanitizeCombinedFilter (#787, D11)', () => {
  it('keeps a well-formed filter as it is', () => {
    const filter = {
      join: 'or',
      items: [
        { columnId: 'age', operator: 'between', value: 1, to: 9 },
        { join: 'and', items: [{ columnId: 'role', values: ['LEAD', null] }, BLANK] },
        { columnId: 'name', values: [] },
        { join: 'and', items: [] },
      ],
    };
    expect(sanitized(filter)).toEqual({ filter, dropped: [] });
  });

  it('gives none for nothing, without a word', () => {
    expect(sanitized(null)).toEqual({ filter: null, dropped: [] });
    expect(sanitized(undefined)).toEqual({ filter: null, dropped: [] });
  });

  it.each([['a text'], [[BLANK]], [{}], [{ join: 'and' }], [{ items: 'x' }], [BLANK]])(
    'gives none for a root that is no group, and names it: %j',
    (raw) => {
      expect(sanitized(raw)).toEqual({ filter: null, dropped: ['combinedFilter'] });
    },
  );

  it('drops a wrong item alone, and names it by its place', () => {
    const items = [
      BLANK,
      { join: 'or', items: [{ columnId: 'name', operator: 'like', value: 'a' }, BLANK] },
      { columnId: 3, operator: 'blank' },
      { operator: 'blank' },
      { columnId: 'age', operator: 'equals', value: Number.NaN },
      { columnId: 'name', values: [42] },
      { columnId: 'name', values: ['a'], operator: 'blank' },
      'name',
      null,
    ];
    expect(sanitized({ join: 'and', items })).toEqual({
      filter: { join: 'and', items: [BLANK, { join: 'or', items: [BLANK] }] },
      dropped: [
        'combinedFilter.items[1].items[0]',
        'combinedFilter.items[2]',
        'combinedFilter.items[3]',
        'combinedFilter.items[4]',
        'combinedFilter.items[5].values[0]',
        'combinedFilter.items[5]',
        'combinedFilter.items[6]',
        'combinedFilter.items[7]',
        'combinedFilter.items[8]',
      ],
    });
  });

  it('drops a wrong key of a set alone', () => {
    const items = [{ columnId: 'name', values: ['a', 42, null] }];
    expect(sanitized({ join: 'and', items })).toEqual({
      filter: { join: 'and', items: [{ columnId: 'name', values: ['a', null] }] },
      dropped: ['combinedFilter.items[0].values[1]'],
    });
  });

  it('keeps a group whose items are all wrong, so the user finds it', () => {
    expect(sanitized({ join: 'or', items: ['x'] })).toEqual({
      filter: { join: 'or', items: [] },
      dropped: ['combinedFilter.items[0]'],
    });
  });

  it('reads a wrong join as "and", and names it', () => {
    const items = [{ join: 'xor', items: [BLANK] }, { items: [BLANK] }];
    expect(sanitized({ join: 'or', items })).toEqual({
      filter: {
        join: 'or',
        items: [
          { join: 'and', items: [BLANK] },
          { join: 'and', items: [BLANK] },
        ],
      },
      dropped: ['combinedFilter.items[0].join', 'combinedFilter.items[1].join'],
    });
  });

  it('takes what has items as a group, without its column', () => {
    const items = [{ columnId: 'name', operator: 'blank', join: 'or', items: [BLANK] }];
    expect(sanitized({ join: 'and', items })).toEqual({
      filter: { join: 'and', items: [{ join: 'or', items: [BLANK] }] },
      dropped: [],
    });
  });

  it('keeps ten levels, and drops a group below them (D6)', () => {
    expect(sanitized(nested(10))).toEqual({ filter: nested(10), dropped: [] });

    const { filter, dropped } = sanitized(nested(11));
    expect(JSON.stringify(filter)).not.toContain('blank');
    expect(dropped).toEqual([`combinedFilter${'.items[0]'.repeat(10)}`]);
  });

  it('reads a filter of any depth without a failure', () => {
    let deep: unknown = BLANK;
    for (let level = 0; level < 100_000; level++) {
      deep = { join: 'and', items: [deep] };
    }
    expect(sanitized(deep).dropped).toHaveLength(1);
  });

  it('writes the keys in one order, and only those that a part has', () => {
    const written = {
      items: [
        { to: 9, value: 1, operator: 'between', columnId: 'age', other: 1 },
        { values: ['a'], columnId: 'name', other: 1 },
        { value: 'x', operator: 'blank', columnId: 'name' },
      ],
      other: 1,
      join: 'or',
    };
    expect(JSON.stringify(sanitized(written).filter)).toBe(
      JSON.stringify({
        join: 'or',
        items: [
          { columnId: 'age', operator: 'between', value: 1, to: 9 },
          { columnId: 'name', values: ['a'] },
          { columnId: 'name', operator: 'blank' },
        ],
      }),
    );
  });
});
