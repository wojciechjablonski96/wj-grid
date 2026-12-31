import { FormulaNode } from './formula-node';
import { FormulaOrder } from './formula-order';

class TestNode extends FormulaNode {
  uses: readonly TestNode[] = [];

  constructor(readonly name: string) {
    super();
  }

  get useCount(): number {
    return this.uses.length;
  }

  useAt(index: number): TestNode {
    return this.uses[index];
  }

  firstWrong(): null {
    return null;
  }

  endCircle(): void {
    // The spec reads the parts from the order.
  }

  calculate(): void {
    // Nothing has a value here.
  }
}

/** The parts of `a>b c>a` and so on, in the order they come when each name is asked for. */
function partsOf(uses: string, asked: string): readonly string[] {
  const nodes = new Map([...'abcdefg'].map((name) => [name, new TestNode(name)]));
  for (const use of uses.split(' ')) {
    const [from, to] = use.split('>');
    nodes.get(from)!.uses = [...to].map((name) => nodes.get(name)!);
  }
  const parts: string[] = [];
  const order = new FormulaOrder((part, isCircle) => {
    const names = part.map((node) => (node as TestNode).name).sort((a, b) => a.localeCompare(b));
    parts.push(names.join('') + (isCircle ? '!' : ''));
  });
  for (const name of asked) {
    order.visit(nodes.get(name)!);
  }
  return parts;
}

describe('FormulaOrder', () => {
  it.each([
    ['a>b b>c', 'a', ['c', 'b', 'a']],
    ['a>bc b>c', 'a', ['c', 'b', 'a']],
    ['a>b b>c', 'cba', ['c', 'b', 'a']],
    ['a>a', 'a', ['a!']],
    ['a>b b>a', 'a', ['ab!']],
    ['a>b b>cb', 'a', ['c', 'b!', 'a']],
    ['a>b b>c c>bd', 'a', ['d', 'bc!', 'a']],
    ['a>b b>ac c>d d>c', 'a', ['cd!', 'ab!']],
  ])('%s asked by %s', (uses, asked, expected) => {
    expect(partsOf(uses, asked)).toEqual(expected);
  });

  it('gives each node once', () => {
    expect(partsOf('a>b b>c', 'abcabc')).toHaveLength(3);
  });

  it.each(['a', 'b', 'c', 'd', 'e'])('finds circles that share a cell from %s', (first) => {
    const parts = partsOf('a>b b>ac c>d d>be e>f', `${first}abcdef`);
    expect([...parts].sort((a, b) => a.localeCompare(b))).toEqual(['abcd!', 'e', 'f']);
  });

  it('does not end the stack', () => {
    const nodes = Array.from({ length: 50_000 }, (_, index) => new TestNode(String(index)));
    nodes.slice(1).forEach((node, index) => (node.uses = [nodes[index]]));
    let count = 0;
    new FormulaOrder(() => count++).visit(nodes.at(-1)!);
    expect(count).toBe(50_000);
  });
});
