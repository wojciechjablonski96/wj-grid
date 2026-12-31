import { closedAround, matchesAndAbove, rowTree, shownTree, treeLinks } from './row-tree';

interface Unit {
  readonly id: number | string;
  readonly parentId?: number | string | null;
}

const keyOf = (unit: Unit): unknown => unit.id;
const parentOf = (unit: Unit): unknown => unit.parentId;

const unit = (id: number | string, parentId?: number | string | null): Unit => ({ id, parentId });

function treeOf(units: readonly Unit[], sorted = units) {
  return rowTree(sorted, keyOf, treeLinks(units, keyOf, parentOf));
}

/** Every row as "level:id", all open. */
function outline(units: readonly Unit[], sorted = units): string {
  const { roots } = treeOf(units, sorted);
  const { rows, places } = shownTree(
    roots,
    (node) => node.children,
    () => true,
  );
  return rows.map((row, index) => `${places[index].level}:${row.id}`).join(' ');
}

const UNITS = [unit(1), unit(2, 1), unit(3), unit(4, 2), unit(5, 1), unit(6, 3)];

describe('rowTree', () => {
  it('puts each row under its parent, wherever they are in the list', () => {
    expect(outline(UNITS)).toBe('1:1 2:2 3:4 2:5 1:3 2:6');
    expect(outline([...UNITS].reverse())).toBe('1:3 2:6 1:1 2:5 2:2 3:4');
  });

  it('leaves a row without its parent at the top, and takes 0 and an empty text as keys', () => {
    expect(outline([unit(1, 9), unit(2, null), unit(0), unit(3, 0), unit(''), unit(4, '')])).toBe(
      '1:1 1:2 1:0 2:3 1: 2:4',
    );
    expect(outline([unit(3), unit(4, '3')])).toBe('1:3 1:4');
  });

  it('opens a circle at its first row as given, whatever the sort', () => {
    const units = [unit(9, 4), unit(3, 5), unit(4, 3), unit(5, 4), unit(7, 7), unit(8, 7)];
    expect(treeLinks(units, keyOf, parentOf).circular).toEqual([3, 7]);
    expect(outline(units)).toBe('1:3 2:4 3:9 3:5 1:7 2:8');
    expect(outline(units, [...units].reverse())).toBe('1:7 2:8 1:3 2:4 3:5 3:9');
  });

  it('gives the children to the first of two rows with one key', () => {
    expect(outline([unit(1), unit(2, 1), unit(1)])).toBe('1:1 2:2 1:1');
  });

  it('takes a chain longer than the stack', () => {
    const chain = Array.from({ length: 50_000 }, (_, index) => unit(index, index - 1));
    const { roots, byKey } = treeOf(chain);
    const { places } = shownTree(
      roots,
      (node) => node.children,
      () => true,
    );
    expect(places.at(-1)).toEqual({ level: 50_000, position: 1, count: 1 });
    expect(matchesAndAbove({ roots, byKey }, [49_999]).size).toBe(50_000);
  });

  it('is what a naive tree is, on random parents', () => {
    for (let round = 0; round < 50; round++) {
      const units = Array.from({ length: 30 }, (_, id) =>
        // A lower id: no circles, so the naive walk ends.
        unit(id, Math.random() < 0.2 ? null : Math.floor(Math.random() * (id + 1)) - 1),
      ).sort(() => Math.random() - 0.5);
      const ids = new Set(units.map(({ id }) => id));
      const naive = (parent: unknown, level: number): string[] =>
        units
          .filter(({ parentId }) => (ids.has(parentId!) ? parentId : null) === parent)
          .flatMap(({ id }) => [`${level}:${id}`, ...naive(id, level + 1)]);
      expect(outline(units)).toBe(naive(null, 1).join(' '));
    }
  });
});

describe('shownTree', () => {
  it('has what is under open rows, with the place of each', () => {
    const { roots } = treeOf(UNITS);
    const { rows, places } = shownTree(
      roots,
      (node) => node.children,
      ({ key }) => key === 1,
    );
    expect(rows.map(keyOf)).toEqual([1, 2, 5, 3]);
    expect(places).toEqual([
      { level: 1, position: 1, count: 2 },
      { level: 2, position: 1, count: 2 },
      { level: 2, position: 2, count: 2 },
      { level: 1, position: 2, count: 2 },
    ]);
  });

  it('has a row for what is not here at the end of an open one, also of one with nothing', () => {
    const { roots } = treeOf(UNITS);
    const { rows, nodes, places } = shownTree(
      roots,
      (node) => node.children,
      ({ key }) => key !== 2,
      {
        gapOf: ({ key }) => (key === 3 ? null : `rest of ${key}`),
        sizeOf: (parent) => (parent === null ? 9 : null),
      },
    );
    const rest = (key: number): string => `rest of ${key}`;
    expect(rows.map((row) => (typeof row === 'string' ? row : row.id))).toEqual([
      ...[1, 2, 5, rest(5), rest(1)],
      ...[3, 6, rest(6)],
    ]);
    expect(nodes.map((node) => (typeof node === 'string' ? node : node.key))).toEqual([
      ...[1, 2, 5, rest(5), rest(1)],
      ...[3, 6, rest(6)],
    ]);
    expect(places.map(({ level, position, count }) => [level, position, count])).toEqual([
      [1, 1, 9],
      [2, 1, null],
      [2, 2, null],
      [3, 1, null],
      [2, 3, null],
      [1, 2, 9],
      [2, 1, null],
      [3, 1, null],
    ]);
  });
});

describe('matchesAndAbove', () => {
  it('keeps what matches and the rows above it', () => {
    const kept = matchesAndAbove(treeOf(UNITS), [4, 3, 99]);
    expect([...kept].map(({ key }) => key)).toEqual([4, 2, 1, 3]);
  });
});

describe('closedAround', () => {
  it('is the outermost closed row around a row, itself apart', () => {
    const node = treeOf(UNITS).byKey.get(4)!;
    expect(closedAround(node, () => false)?.key).toBe(1);
    expect(closedAround(node, ({ key }) => key === 1)?.key).toBe(2);
    expect(closedAround(node, ({ key }) => key !== 4)).toBeNull();
  });
});
