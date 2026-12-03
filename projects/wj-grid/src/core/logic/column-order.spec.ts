import { legalPlacements } from './column-moves';
import {
  MoveSide,
  MoveTarget,
  EDGE_SCROLL_SPEED,
  applyMoveKey,
  duplicateIds,
  edgeScrollStep,
  effectiveOrder,
  move,
  sameTarget,
} from './column-order';

/** Ids as one string per letter, so the tables stay readable: 'ABC' is ['A', 'B', 'C']. */
function ids(letters: string): string[] {
  return letters.split('');
}

describe('effectiveOrder', () => {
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
    ['a column declared again finds its stale entry', 'ABC', 'CBXA', 'CBXA'],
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

describe('move', () => {
  const cases: [string, string, string, string, MoveSide, string][] = [
    ['before an anchor', 'ABCD', 'D', 'B', 'before', 'ADBC'],
    ['after an anchor', 'ABCD', 'A', 'C', 'after', 'BCAD'],
    ['unknown and hidden ids keep their relative places', 'AZBC', 'C', 'A', 'before', 'CAZB'],
    ['A B(hidden) C, C one shown step left', 'ABC', 'C', 'A', 'before', 'CAB'],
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

describe('applyMoveKey', () => {
  /** B is hidden: C moves over it. No groups, so every gap is legal. */
  const order = ids('ABCD');
  const shownIds = new Set(ids('ACD'));
  const groups = { chains: new Map(order.map((id) => [id, []])), kept: new Set<string>() };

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
      {
        placements: legalPlacements(
          order,
          { kind: 'column', id: columnId },
          groups,
          new Map(),
          shownIds,
        ),
        rtl,
      },
    );
  }

  it('gives a limit when there are no placements', () => {
    expect(
      applyMoveKey(
        null,
        {
          key: 'ArrowLeft',
          shiftKey: false,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          repeat: false,
        },
        { placements: [], rtl: false },
      ).effect,
    ).toBe('limit');
  });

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

  it('ignores held Home and End, so a held key acts once', () => {
    const ignored = { target: null, effect: 'ignore', preventDefault: true };
    expect(press(null, 'Home', { repeat: true })).toEqual(ignored);
    expect(press(null, 'End', { repeat: true })).toEqual(ignored);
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

describe('sameTarget', () => {
  it('compares anchor and side; null equals only null', () => {
    expect(sameTarget({ anchorId: 'A', side: 'before' }, { anchorId: 'A', side: 'before' })).toBe(
      true,
    );
    expect(sameTarget({ anchorId: 'A', side: 'before' }, { anchorId: 'A', side: 'after' })).toBe(
      false,
    );
    expect(sameTarget({ anchorId: 'A', side: 'before' }, { anchorId: 'B', side: 'before' })).toBe(
      false,
    );
    expect(sameTarget(null, null)).toBe(true);
    expect(sameTarget(null, { anchorId: 'A', side: 'after' })).toBe(false);
  });
});

describe('edgeScrollStep', () => {
  // A container from 100 to 500 px, with a 48 px zone (3 rem at 16 px).
  const step = (x: number, elapsed = 16) => edgeScrollStep(x, 100, 500, 48, elapsed);

  it('is 0 outside the zones', () => {
    expect(step(148)).toBe(0);
    expect(step(300)).toBe(0);
    expect(step(452)).toBe(0);
  });

  it('scrolls towards the left near the left edge, and beyond it', () => {
    expect(step(147)).toBe(-EDGE_SCROLL_SPEED * 16);
    expect(step(50)).toBe(-EDGE_SCROLL_SPEED * 16);
  });

  it('scrolls towards the right near the right edge, and beyond it', () => {
    expect(step(453)).toBe(EDGE_SCROLL_SPEED * 16);
    expect(step(600)).toBe(EDGE_SCROLL_SPEED * 16);
  });

  it('scales with the time since the last frame', () => {
    expect(step(460, 32)).toBe(2 * step(460, 16));
    expect(step(460, 0)).toBe(0);
  });
});
