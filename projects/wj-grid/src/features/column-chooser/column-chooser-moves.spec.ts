import { signal } from '@angular/core';
import type { ColumnListDrag, ListPlace } from '../../core/column-list/column-list-drag';
import type { ChooserNode } from '../../core/logic/chooser-tree';
import { type MoveUnit, legalPlacements, moveBlock, unitIds } from '../../core/logic/column-moves';
import type { WjGridPin } from '../../core/model/wj-grid-column-base';
import { ColumnChooserMoves } from './column-chooser-moves';

/* What the list of the chooser asks of the grid for its moves (#858, D2), over a small model. */

interface Setup {
  /** Declared ids with their groups. */
  readonly chains: Readonly<Record<string, readonly string[]>>;
  readonly kept?: readonly string[];
  readonly sides?: Readonly<Record<string, WjGridPin>>;
}

/** The moves of a model whose order is `order`, one letter for each column. */
function movesOf(order: string, setup: Setup) {
  const ids = signal<readonly string[]>([...order]);
  const canMove = signal(true);
  const written: string[] = [];
  const said: string[] = [];
  const groups = signal({
    chains: new Map(Object.entries(setup.chains)),
    kept: new Set(setup.kept ?? []),
  });
  const sides = signal(new Map(Object.entries(setup.sides ?? {})));
  const shown = (): ReadonlySet<string> => new Set(groups().chains.keys());
  const moves = new ColumnChooserMoves({
    canMove,
    columnModel: {
      effectiveIds: ids,
      chosenSides: sides,
      moveGroups: groups,
      headerOf: (id) => `Column ${id}`,
      groupHeaderOf: (id) => `Group ${id}`,
      legalPlacements: (unit) => legalPlacements(ids(), unit, groups(), sides(), shown()),
      orderWith: (unit, target) =>
        unit && target
          ? moveBlock(ids(), unitIds(unit, ids(), groups(), sides(), shown()), target)
          : ids(),
      limitGroupHeader: () => null,
      move: (next) => {
        written.push(next.join(''));
        ids.set(next);
      },
    },
    texts: () => ({ chooserPosition: (header, at, count) => `${header}: ${at} of ${count}` }),
    say: (text) => said.push(text),
  });
  return { moves, ids, canMove, groups, written, said };
}

/** `x g(a b)`: a tree, as it nests. */
function show(nodes: readonly ChooserNode[]): string {
  return nodes
    .map((node) => (node.kind === 'column' ? node.id : `${node.groupId}(${show(node.children)})`))
    .join(' ');
}

const column = (id: string): MoveUnit => ({ kind: 'column', id });

function placesOf(moves: ColumnListDrag, unit: MoveUnit): string[] {
  return moves
    .placesOf(unit)
    .map(({ target, tree }: ListPlace) => (target ? '' : 'own: ') + show(tree));
}

const PLAIN: Setup = { chains: { a: [], b: [], c: [] } };

describe('ColumnChooserMoves (#858, D2)', () => {
  describe('placesOf', () => {
    it('gives each legal place with the list as it would be, the own one among them', () => {
      expect(placesOf(movesOf('abc', PLAIN).moves, column('b'))).toEqual([
        'b a c',
        'own: a b c',
        'a c b',
      ]);
    });

    it('splits a group that may be split, and none that is kept together', () => {
      const chains = { a: ['g'], b: ['g'], x: [] };

      expect(placesOf(movesOf('abx', { chains }).moves, column('x'))).toEqual([
        'x g(a b)',
        'g(a) x g(b)',
        'own: g(a b) x',
      ]);
      expect(placesOf(movesOf('abx', { chains, kept: ['g'] }).moves, column('x'))).toEqual([
        'x g(a b)',
        'own: g(a b) x',
      ]);
    });

    it('moves the run of a group as one', () => {
      const { moves } = movesOf('abx', { chains: { a: ['g'], b: ['g'], x: [] } });

      expect(placesOf(moves, { kind: 'group', groupId: 'g', originId: 'b' })).toEqual([
        'own: g(a b) x',
        'x g(a b)',
      ]);
    });

    it('keeps a pinned column that is declared last on its side, at the top', () => {
      const { moves } = movesOf('abc', { ...PLAIN, sides: { c: 'start' } });

      expect(placesOf(moves, column('a'))).toEqual(['own: c a b', 'c b a']);
      expect(placesOf(moves, column('c'))).toEqual(['own: c a b']);
    });

    it('leaves out an id of the order that is not declared', () => {
      expect(placesOf(movesOf('a?bc', PLAIN).moves, column('c'))).toEqual([
        'c a b',
        'a c b',
        'own: a b c',
      ]);
    });

    it('is empty without `reorderColumns`, and for a column that is gone', () => {
      const { moves, canMove } = movesOf('abc', PLAIN);

      expect(moves.placesOf(column('gone'))).toEqual([]);
      canMove.set(false);
      expect(moves.placesOf(column('a'))).toEqual([]);
    });
  });

  describe('drop', () => {
    it('writes the order once and says the position', () => {
      const { moves, written, said } = movesOf('abc', PLAIN);

      moves.drop(column('a'), { anchorId: 'c', side: 'after' });

      expect(written).toEqual(['bca']);
      expect(said).toEqual(['Column a: 3 of 3']);
    });

    it('says where a group starts', () => {
      const { moves, written, said } = movesOf('abx', { chains: { a: ['g'], b: ['g'], x: [] } });

      moves.drop({ kind: 'group', groupId: 'g', originId: 'b' }, { anchorId: 'x', side: 'after' });

      expect(written).toEqual(['xab']);
      expect(said).toEqual(['Group g: 2 of 3']);
    });

    it('writes nothing with no target, and says the position it has', () => {
      const { moves, written, said } = movesOf('abc', PLAIN);

      moves.drop(column('b'), null);

      expect(written).toEqual([]);
      expect(said).toEqual(['Column b: 2 of 3']);
    });

    it('writes nothing to a target that is no longer legal', () => {
      const { moves, written, said } = movesOf('abx', {
        chains: { a: ['g'], b: ['g'], x: [] },
        kept: ['g'],
      });

      moves.drop(column('x'), { anchorId: 'a', side: 'after' });

      expect(written).toEqual([]);
      expect(said).toEqual(['Column x: 3 of 3']);
    });

    it('says nothing of a column that is gone', () => {
      const { moves, written, said } = movesOf('abc', PLAIN);

      moves.drop(column('gone'), null);
      moves.drop({ kind: 'group', groupId: 'g', originId: 'a' }, null);

      expect(written).toEqual([]);
      expect(said).toEqual([]);
    });
  });

  describe('step', () => {
    it('moves one place and says it, and does nothing at an end', () => {
      const { moves, written, said } = movesOf('abc', PLAIN);

      moves.step(column('a'), 'down');
      moves.step(column('b'), 'up');

      expect(written).toEqual(['bac']);
      expect(said).toEqual(['Column a: 2 of 3']);
    });
  });
});
