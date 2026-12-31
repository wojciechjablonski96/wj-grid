import type { ExpressionValue } from './expression-values';
import { type TestRow, testReader, testRevision } from './formula-sheet.testing';

const ROWS = 8;
const IDS = ['n', 'm', 'x'];

/** Repeatable numbers from 0 to `below`. */
function randomFrom(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
}

/** A formula in parts, for the plain calculation, with its text. */
type Part =
  | { readonly add: readonly { readonly id: string; readonly at: number }[] }
  | { readonly sum: string; readonly from: number; readonly to: number };

interface RandomCell {
  readonly text: string;
  readonly part: Part;
}

function randomCell(random: (below: number) => number): RandomCell | number {
  const id = IDS[random(3)];
  switch (random(4)) {
    case 0: {
      const [from, to] = [random(ROWS), random(ROWS)];
      return {
        text: `=SUM([${id}]"${from + 1}":[${id}]"${to + 1}")`,
        part: { sum: id, from: Math.min(from, to), to: Math.max(from, to) },
      };
    }
    case 1: {
      const add = [
        { id, at: random(ROWS) },
        { id: IDS[random(3)], at: random(ROWS) },
      ];
      return {
        text: `=${add.map((cell) => `[${cell.id}]"${cell.at + 1}"`).join('+')}`,
        part: { add },
      };
    }
    default:
      return random(10);
  }
}

type RandomRow = Readonly<Record<string, RandomCell | number>>;

/** As D13 and D14 say it, cell by cell and without any order: slow, and easy to read. */
class PlainSheet {
  constructor(private readonly rows: readonly RandomRow[]) {}

  outcome(id: string, at: number): ExpressionValue {
    const cell = this.rows[at][id];
    if (typeof cell === 'number') {
      return cell;
    }
    if (this.reaches(id, at, id, at)) {
      return '!circle';
    }
    const values = usedBy(cell.part).map((used) => this.outcome(used.id, used.at));
    return values.some((value) => typeof value === 'string')
      ? '!wrong-cell'
      : values.reduce<number>((sum, value) => sum + Number(value), 0);
  }

  private reaches(id: string, at: number, target: string, targetAt: number): boolean {
    const seen = new Set<string>();
    const isFound = (from: string, fromAt: number): boolean => {
      const cell = this.rows[fromAt][from];
      return (
        typeof cell !== 'number' &&
        usedBy(cell.part).some((used) => {
          const key = `${used.id}${used.at}`;
          const isNew = !seen.has(key);
          seen.add(key);
          return (
            (used.id === target && used.at === targetAt) || (isNew && isFound(used.id, used.at))
          );
        })
      );
    };
    return isFound(id, at);
  }
}

function usedBy(part: Part): readonly { readonly id: string; readonly at: number }[] {
  return 'add' in part
    ? part.add
    : Array.from({ length: part.to - part.from + 1 }, (_, index) => ({
        id: part.sum,
        at: part.from + index,
      }));
}

describe('random sheets', () => {
  it.each(Array.from({ length: 200 }, (_, index) => index + 1))('sheet %i', (seed) => {
    const random = randomFrom(seed * 7919);
    const cells = Array.from({ length: ROWS }, (): RandomRow => {
      return { n: randomCell(random), m: randomCell(random), x: random(10) };
    });
    const rows = cells.map((row): TestRow =>
      Object.fromEntries(
        Object.entries(row).map(([id, cell]) => [id, typeof cell === 'number' ? cell : cell.text]),
      ),
    );
    const plain = new PlainSheet(cells);
    const revision = testRevision(rows);
    // Not from the first to the last: what a cell says must not depend on it.
    for (let count = 0; count < 40; count++) {
      const [id, at] = [IDS[random(2)], random(ROWS)];
      const result = revision.resultOf(rows[at], id);
      const shown = result?.problem ? `!${result.problem.code}` : (result?.value ?? rows[at][id]);
      expect([id, at, shown]).toEqual([id, at, plain.outcome(id, at)]);
    }
  });
});

describe('random texts', () => {
  const PIECES = [...'=+-*/&<>(),;:%$"[]19 ', '[n]', '[t]', '[n]"1"', ':[n]', 'SUM(', 'IF(', '[z]'];

  it('never throw', () => {
    const random = randomFrom(20_261_231);
    const reader = testReader();
    for (let count = 0; count < 5000; count++) {
      const pieces = Array.from({ length: random(12) }, () => PIECES[random(PIECES.length)]);
      const rows = [{ n: `=${pieces.join('')}` }];
      const result = testRevision(rows, reader).resultOf(rows[0], 'n');
      expect(result?.problem === null || result?.value === null).toBe(true);
    }
  });
});
