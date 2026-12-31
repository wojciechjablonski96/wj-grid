import type {
  ExpressionFault,
  ExpressionPlace,
  ExpressionProblem,
  ExpressionToken,
  RowPart,
} from './expression-tokens';
import { WrongExpression } from './wrong-expression';

/** A part of an expression, with the parts it is made of. */
export type ExpressionNode = ExpressionPlace &
  (
    | { readonly kind: 'number'; readonly value: number }
    | { readonly kind: 'text'; readonly value: string }
    /** Without `row` it is the cell of the own row. */
    | { readonly kind: 'column'; readonly id: string; readonly row?: RowPart }
    /** The cells between two of a column, in either order (#887, D4). */
    | {
        readonly kind: 'range';
        readonly id: string;
        readonly from?: RowPart;
        readonly to?: RowPart;
      }
    /** An operator is a call too, by its sign; `negate` is the sign before a value. */
    | { readonly kind: 'call'; readonly name: string; readonly args: readonly ExpressionNode[] }
  );

/** A cell that an expression names. */
export type CellNode = Extract<ExpressionNode, { readonly kind: 'column' }>;
export type RangeNode = Extract<ExpressionNode, { readonly kind: 'range' }>;

export type ParsedExpression =
  { readonly tree: ExpressionNode } | { readonly problem: ExpressionProblem };

/** The operators between two values, from weak to strong. */
const COMPARISONS = ['=', '<>', '<', '<=', '>', '>='];
const LEVELS = [COMPARISONS, ['&'], ['+', '-'], ['*', '/']];

/** Brackets, calls and signs inside each other: more would be too deep for the stack. */
const MOST_LEVELS = 100;

/** Reads the pieces of an expression, or says what is the first thing wrong in it. */
export function parseExpression(tokens: readonly ExpressionToken[]): ParsedExpression {
  try {
    return { tree: new ExpressionParser(tokens).parse() };
  } catch (error) {
    if (error instanceof WrongExpression) {
      return { problem: error.problem };
    }
    throw error;
  }
}

/** The ids of the columns that an expression reads in its own row. */
export function ownColumnsIn(tree: ExpressionNode): ReadonlySet<string> {
  const ids = new Set<string>();
  const visit = (node: ExpressionNode): void => {
    if (node.kind === 'call') {
      node.args.forEach(visit);
    } else if (node.kind === 'column' && !node.row) {
      ids.add(node.id);
    }
  };
  visit(tree);
  return ids;
}

/** One method for each level of the grammar, from the weakest operator to a single value. */
class ExpressionParser {
  private readonly tokens: readonly ExpressionToken[];
  private next = 0;
  private level = 0;

  constructor(tokens: readonly ExpressionToken[]) {
    const pieces = tokens.filter((token) => token.kind !== 'space');
    // People start with it in a spreadsheet.
    this.tokens = pieces[0]?.raw === '=' ? pieces.slice(1) : pieces;
  }

  parse(): ExpressionNode {
    if (this.tokens.length === 0) {
      throw new WrongExpression({ code: 'empty', start: 0, end: 0 });
    }
    const tree = this.operation(0);
    const left = this.peek();
    if (left) {
      this.fail(left, { code: 'unexpected' });
    }
    return tree;
  }

  /** Values with operators of a level between them, from left to right. */
  private operation(level: number): ExpressionNode {
    if (level === LEVELS.length) {
      return this.signed();
    }
    const operators = LEVELS[level];
    let node = this.operation(level + 1);
    for (let count = 0; this.isSymbol(...operators); count++) {
      const operator = this.take();
      if (count > 0 && operators === COMPARISONS) {
        this.fail(operator, { code: 'chained' });
      }
      const right = this.operation(level + 1);
      node = call(operator.raw, [node, right], node.start, right.end);
    }
    return node;
  }

  private signed(): ExpressionNode {
    if (!this.isSymbol('-')) {
      return this.percentage();
    }
    const sign = this.take();
    const value = this.inside(sign, () => this.signed());
    return call('negate', [value], sign.start, value.end);
  }

  private percentage(): ExpressionNode {
    let node = this.value();
    while (this.isSymbol('%')) {
      node = call('%', [node], node.start, this.take().end);
    }
    return node;
  }

  private value(): ExpressionNode {
    const token = this.peek();
    if (!token || token.kind === 'separator' || (token.kind === 'symbol' && token.raw !== '(')) {
      return this.missingValue();
    }
    this.take();
    const { start, end, value } = token;
    switch (token.kind) {
      case 'number':
        return { kind: 'number', value: Number(value), start, end };
      case 'text':
        return { kind: 'text', value, start, end };
      case 'column':
        return this.cells(token);
      case 'name':
        return this.functionCall(token);
      default:
        return this.brackets(token);
    }
  }

  /** A cell, or those from it to another one. */
  private cells({ value: id, row, start, end }: ExpressionToken): ExpressionNode {
    if (!this.isSymbol(':')) {
      return { kind: 'column', id, ...(row && { row }), start, end };
    }
    const colon = this.take();
    const other = this.peek();
    if (other?.kind !== 'column') {
      return this.fail(colon, { code: 'range' });
    }
    this.take();
    const place = { start, end: other.end };
    return other.value === id
      ? {
          kind: 'range',
          id,
          ...(row && { from: row }),
          ...(other.row && { to: other.row }),
          ...place,
        }
      : this.fail(place, { code: 'range' });
  }

  private brackets(open: ExpressionToken): ExpressionNode {
    const node = this.inside(open, () => this.operation(0));
    this.close();
    return node;
  }

  private functionCall(name: ExpressionToken): ExpressionNode {
    if (!this.isSymbol('(')) {
      this.fail(name, { code: 'name', name: name.raw });
    }
    this.take();
    const args = this.isSymbol(')') ? [] : this.inside(name, () => this.arguments());
    return call(name.value, args, name.start, this.close().end);
  }

  private arguments(): readonly ExpressionNode[] {
    const args = [this.operation(0)];
    while (this.peek()?.kind === 'separator') {
      this.take();
      args.push(this.operation(0));
    }
    return args;
  }

  private close(): ExpressionToken {
    if (this.isSymbol(')')) {
      return this.take();
    }
    const token = this.peek();
    return token
      ? this.fail(token, { code: 'unexpected' })
      : this.fail(this.afterLast(), { code: 'missing-bracket' });
  }

  private inside<R>(opening: ExpressionPlace, read: () => R): R {
    this.level++;
    if (this.level > MOST_LEVELS) {
      this.fail(opening, { code: 'too-long' });
    }
    const result = read();
    this.level--;
    return result;
  }

  private isSymbol(...signs: readonly string[]): boolean {
    const token = this.peek();
    return token?.kind === 'symbol' && signs.includes(token.raw);
  }

  /** The next piece; one that cannot be read ends the reading here. */
  private peek(): ExpressionToken | undefined {
    const token = this.tokens.at(this.next);
    if (token?.problem) {
      throw new WrongExpression(token.problem);
    }
    return token;
  }

  private take(): ExpressionToken {
    return this.tokens[this.next++];
  }

  private missingValue(): never {
    this.fail(this.afterLast(), {
      code: 'missing-value',
      after: this.tokens[this.next - 1]?.raw ?? '',
    });
  }

  /** The empty place after what was read. */
  private afterLast(): ExpressionPlace {
    const end = this.tokens[this.next - 1]?.end ?? this.tokens[0].start;
    return { start: end, end };
  }

  private fail({ start, end }: ExpressionPlace, fault: ExpressionFault): never {
    throw new WrongExpression({ ...fault, start, end });
  }
}

function call(
  name: string,
  args: readonly ExpressionNode[],
  start: number,
  end: number,
): ExpressionNode {
  return { kind: 'call', name, args, start, end };
}
