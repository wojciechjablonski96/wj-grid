import {
  MoveDirection,
  MoveSide,
  MoveTarget,
  applyMoveKey,
  duplicateIds,
  effectiveOrder,
  listStep,
  move,
  shownEdge,
  shownStep,
} from './column-order';

/** Ids as one string per letter, so the tables stay readable: 'ABC' is ['A', 'B', 'C']. */
function ids(letters: string): string[] {
  return letters.split('');
}

describe('effectiveOrder (D1, D3)', () => {
  const cases: [string, string, string, string][] = [
    ['empty saved gives the declared order', 'ABC', '', 'ABC'],
    ['a complete saved order wins', 'ABC', 'CAB', 'CAB'],
    ['unknown ids stay in place', 'ABC', 'CZAB', 'CZAB'],
    ['duplicates: the first wins', 'ABC', 'CACB', 'CAB'],
    ['a new column in the middle goes after its predecessor', 'ABXC', 'CBA', 'CBXA'],
    ['a new column at the start goes before its successor', 'XABC', 'CBA', 'CBXA'],
    ['a new column at the end goes after its predecessor', 'ABCX', 'CAB', 'CXAB'],
    ['two adjacent new columns keep their declared order', 'AXYB', 'BA', 'BAXY'],
    ['two new columns at the start keep their declared order', 'XYAB', 'BA', 'BXYA'],
    ['a new column whose predecessor is new follows it', 'AXYB', 'B', 'AXYB'],
    ['no placed neighbour: at the end', 'XY', 'Z', 'ZXY'],
    ['CUJ 7: a column declared again finds its stale entry', 'ABC', 'CBXA', 'CBXA'],
  ];

  it.each(cases)('%s', (_, declared, saved, expected) => {
    expect(effectiveOrder(ids(declared), ids(saved))).toEqual(ids(expected));
  });

  it('returns the declared ids themselves when nothing is saved', () => {
    const declared = ids('ABC');

    expect(effectiveOrder(declared, [])).toBe(declared);
  });

  it('never mutates its inputs', () => {
    const declared = Object.freeze(ids('AXB'));
    const saved = Object.freeze(ids('BAA'));

    expect(effectiveOrder(declared, saved)).toEqual(ids('BAX'));
  });
});

describe('move (D1, D9)', () => {
  const cases: [string, string, string, string, MoveSide, string][] = [
    ['before an anchor', 'ABCD', 'D', 'B', 'before', 'ADBC'],
    ['after an anchor', 'ABCD', 'A', 'C', 'after', 'BCAD'],
    ['unknown and hidden ids keep their relative places', 'AZBC', 'C', 'A', 'before', 'CAZB'],
    ['Goal 3: A B(hidden) C, C one shown step left', 'ABC', 'C', 'A', 'before', 'CAB'],
  ];

  it.each(cases)('%s', (_, order, id, anchor, side, expected) => {
    expect(move(ids(order), id, anchor, side)).toEqual(ids(expected));
  });

  it('returns the same array when nothing changes', () => {
    const order = ids('ABC');

    expect(move(order, 'B', 'A', 'after')).toBe(order);
    expect(move(order, 'B', 'C', 'before')).toBe(order);
    expect(move(order, 'B', 'B', 'before')).toBe(order);
    expect(move(order, 'X', 'A', 'before')).toBe(order);
    expect(move(order, 'A', 'X', 'before')).toBe(order);
  });

  it('gives the same result from the effective order and from a pending move', () => {
    const effective = ids('ABCD');
    const pending = move(effective, 'A', 'C', 'after');

    expect(move(pending, 'A', 'D', 'after')).toEqual(move(effective, 'A', 'D', 'after'));
    expect(move(pending, 'A', 'B', 'before')).toEqual(move(effective, 'A', 'B', 'before'));
  });
});

describe('steps', () => {
  /** B is hidden; Z is unknown. */
  const order = ids('ABZCD');
  const shown = new Set(ids('ACD'));
  const step = (id: string, direction: MoveDirection) => shownStep(order, shown, id, direction);

  it('steps over hidden and unknown ids', () => {
    expect(step('C', 'start')).toEqual({ anchorId: 'A', side: 'before' });
    expect(step('A', 'end')).toEqual({ anchorId: 'C', side: 'after' });
  });

  it('gives null at an edge or for a column not shown', () => {
    expect(step('A', 'start')).toBeNull();
    expect(step('D', 'end')).toBeNull();
    expect(step('B', 'end')).toBeNull();
  });

  it('moves to the first and last shown position', () => {
    expect(shownEdge(order, shown, 'C', 'start')).toEqual({ anchorId: 'A', side: 'before' });
    expect(shownEdge(order, shown, 'C', 'end')).toEqual({ anchorId: 'D', side: 'after' });
    expect(shownEdge(order, shown, 'A', 'start')).toBeNull();
    expect(shownEdge(order, shown, 'D', 'end')).toBeNull();
    expect(shownEdge(order, shown, 'B', 'end')).toBeNull();
  });

  it('list steps do not skip hidden columns, only unknown ids', () => {
    const declared = ids('ABCD');

    expect(listStep(order, declared, 'C', 'start')).toEqual({ anchorId: 'B', side: 'before' });
    expect(listStep(order, declared, 'A', 'end')).toEqual({ anchorId: 'B', side: 'after' });
    expect(listStep(order, declared, 'A', 'start')).toBeNull();
    expect(listStep(order, declared, 'D', 'end')).toBeNull();
  });
});

describe('applyMoveKey (D8, § 6)', () => {
  /** B is hidden: C moves over it. */
  const order = ids('ABCD');
  const shownIds = new Set(ids('ACD'));

  function press(
    target: MoveTarget | null,
    key: string,
    extra: Partial<{
      shiftKey: boolean;
      ctrlKey: boolean;
      metaKey: boolean;
      altKey: boolean;
      repeat: boolean;
    }> = {},
    { columnId = 'C', rtl = false } = {},
  ) {
    return applyMoveKey(
      target,
      {
        key,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        repeat: false,
        ...extra,
      },
      { order, shownIds, columnId, rtl },
    );
  }

  it('steps one shown position, over hidden columns', () => {
    expect(press(null, 'ArrowLeft')).toEqual({
      target: { anchorId: 'A', side: 'before' },
      effect: 'step',
      preventDefault: true,
    });
    expect(press(null, 'ArrowRight')).toEqual({
      target: { anchorId: 'D', side: 'after' },
      effect: 'step',
      preventDefault: true,
    });
  });

  it('steps from the pending target, and drops a target that gives the order back', () => {
    const first: MoveTarget = { anchorId: 'A', side: 'before' };

    // C A B D: the next step towards the end shows A C D again, the effective order.
    expect(press(first, 'ArrowRight')).toEqual({
      target: null,
      effect: 'step',
      preventDefault: true,
    });
  });

  it('repeats held arrows', () => {
    expect(press(null, 'ArrowLeft', { repeat: true }).effect).toBe('step');
  });

  it('mirrors the arrows in RTL', () => {
    expect(press(null, 'ArrowRight', {}, { rtl: true }).target).toEqual({
      anchorId: 'A',
      side: 'before',
    });
    expect(press(null, 'ArrowLeft', {}, { rtl: true }).target).toEqual({
      anchorId: 'D',
      side: 'after',
    });
  });

  it('stays at an edge and reports a limit', () => {
    const atStart: MoveTarget = { anchorId: 'A', side: 'before' };

    expect(press(atStart, 'ArrowLeft')).toEqual({
      target: atStart,
      effect: 'limit',
      preventDefault: true,
    });
    expect(press(null, 'ArrowRight', {}, { columnId: 'D' })).toEqual({
      target: null,
      effect: 'limit',
      preventDefault: true,
    });
  });

  it('goes to the first and last shown position with Home and End', () => {
    expect(press(null, 'Home').target).toEqual({ anchorId: 'A', side: 'before' });
    expect(press(null, 'End').target).toEqual({ anchorId: 'D', side: 'after' });
    expect(press(null, 'Home', {}, { columnId: 'A' }).effect).toBe('limit');
  });

  it('confirms on Enter and Tab; only Tab keeps its default', () => {
    const target: MoveTarget = { anchorId: 'A', side: 'before' };

    expect(press(target, 'Enter')).toEqual({ target, effect: 'confirm', preventDefault: true });
    expect(press(target, 'Tab')).toEqual({ target, effect: 'confirm', preventDefault: false });
    expect(press(target, 'Tab', { shiftKey: true })).toEqual({
      target,
      effect: 'confirm',
      preventDefault: false,
    });
  });

  it('ignores held Enter and passes Alt+Enter on', () => {
    expect(press(null, 'Enter', { repeat: true })).toEqual({
      target: null,
      effect: 'ignore',
      preventDefault: true,
    });
    expect(press(null, 'Enter', { altKey: true })).toEqual({
      target: null,
      effect: 'pass',
      preventDefault: false,
    });
  });

  it('cancels on Escape and drops the target', () => {
    expect(press({ anchorId: 'A', side: 'before' }, 'Escape')).toEqual({
      target: null,
      effect: 'cancel',
      preventDefault: true,
    });
  });

  it.each([
    ['ArrowLeft', { shiftKey: true }],
    ['ArrowRight', { ctrlKey: true }],
    ['ArrowLeft', { metaKey: true }],
    ['ArrowRight', { altKey: true }],
    ['ArrowUp', {}],
    ['ArrowDown', {}],
    ['PageUp', {}],
    ['PageDown', {}],
    [' ', {}],
    ['F2', {}],
    ['F10', { shiftKey: true }],
  ])('ignores %s %o and prevents its default', (key, extra) => {
    expect(press(null, key, extra)).toEqual({
      target: null,
      effect: 'ignore',
      preventDefault: true,
    });
  });

  it('passes other keys on', () => {
    expect(press(null, 'a')).toEqual({ target: null, effect: 'pass', preventDefault: false });
    expect(press(null, 'F10')).toEqual({ target: null, effect: 'pass', preventDefault: false });
  });
});

describe('duplicateIds', () => {
  it('lists each repeated id once', () => {
    expect(duplicateIds(ids('ABACAB'))).toEqual(ids('AB'));
    expect(duplicateIds(ids('ABC'))).toEqual([]);
  });
});
