import { type DecimalSign, tokensOf } from './expression-tokens';
import { type ExpressionNode, columnsIn, parseExpression } from './expression-tree';

/** `1 + [a]` as `(+ 1 [a])`. */
function written(node: ExpressionNode): string {
  switch (node.kind) {
    case 'number':
      return String(node.value);
    case 'text':
      return JSON.stringify(node.value);
    case 'column':
      return `[${node.id}]`;
    default:
      return `(${[node.name, ...node.args.map(written)].join(' ')})`;
  }
}

function parsed(text: string, decimal: DecimalSign = '.'): string {
  const result = parseExpression(tokensOf(text, decimal));
  if ('problem' in result) {
    const { code, start, end } = result.problem;
    return `${code} ${start}-${end}`;
  }
  return written(result.tree);
}

describe('parseExpression', () => {
  it.each([
    ['1 + 2 * 3', '(+ 1 (* 2 3))'],
    ['(1 + 2) * 3', '(* (+ 1 2) 3)'],
    ['8 - 3 - 2', '(- (- 8 3) 2)'],
    ['8 / 4 / 2', '(/ (/ 8 4) 2)'],
    ['-[a] * 2', '(* (negate [a]) 2)'],
    ['2 * -3', '(* 2 (negate 3))'],
    ['- -1', '(negate (negate 1))'],
    ['-22%', '(negate (% 22))'],
    ['2%%', '(% (% 2))'],
    ['"a" & 1 + 2', '(& "a" (+ 1 2))'],
    ['[a] & "x" = "bx"', '(= (& [a] "x") "bx")'],
    ['[a]<>[b]', '(<> [a] [b])'],
    ['[a]<=[b]', '(<= [a] [b])'],
    ['(1 < 2) = (3 < 4)', '(= (< 1 2) (< 3 4))'],
    ['if([a] > 1, "x", MIN(1; 2))', '(IF (> [a] 1) "x" (MIN 1 2))'],
    ['TODAY()', '(TODAY)'],
    ['= 1 + 1', '(+ 1 1)'],
    [' 0.5 ', '0.5'],
    ['"say ""hi"""', String.raw`"say \"hi\""`],
    ['[a ]] b]', '[a ] b]'],
    ['[a]\n+ 1', '(+ [a] 1)'],
  ])('reads %s', (text, tree) => {
    expect(parsed(text)).toBe(tree);
  });

  it.each([
    ['1,5 + 1', '(+ 1.5 1)'],
    ['MIN(1, 5)', '(MIN 1 5)'],
    ['ROUND([a],2)', '(ROUND [a] 2)'],
    ['MIN(1,5)', '(MIN 1.5)'],
    ['MIN(1,5;2)', '(MIN 1.5 2)'],
    ['1.500', 'decimal-sign 0-5'],
    ['MIN(1,2,3)', 'decimal-sign 4-9'],
  ])('reads %s where the comma is for decimals', (text, tree) => {
    expect(parsed(text, ',')).toBe(tree);
  });

  it.each([
    ['', 'empty 0-0'],
    ['  ', 'empty 0-0'],
    ['=', 'empty 0-0'],
    ['1 +', 'missing-value 3-3'],
    ['1 + ', 'missing-value 3-3'],
    ['* 2', 'missing-value 0-0'],
    ['2 * / 3', 'missing-value 3-3'],
    ['MIN(1,)', 'missing-value 6-6'],
    ['MIN(,1)', 'missing-value 4-4'],
    ['()', 'missing-value 1-1'],
    ['+1', 'missing-value 0-0'],
    ['(1 + 2', 'missing-bracket 6-6'],
    ['MIN(1, 2', 'missing-bracket 8-8'],
    ['1 + 2)', 'unexpected 5-6'],
    ['[a] [b]', 'unexpected 4-7'],
    ['1, 2', 'unexpected 1-2'],
    ['1 < 2 < 3', 'chained 6-7'],
    ['Price * 2', 'name 0-5'],
    ['1.2.3', 'decimal-sign 0-5'],
    ['.5', 'character 0-1'],
    ['1 # 2', 'character 2-3'],
    ['😀', 'character 0-2'],
    ['"abc', 'open-text 0-4'],
    ['[abc + 1', 'open-column 0-8'],
  ])('says what is wrong in "%s"', (text, problem) => {
    expect(parsed(text)).toBe(problem);
  });

  it('says after what a value is missing', () => {
    const result = parseExpression(tokensOf('2 * ', '.'));
    expect(result).toEqual({ problem: { code: 'missing-value', after: '*', start: 3, end: 3 } });
  });

  it('places each part', () => {
    const result = parseExpression(tokensOf('1 + ABS([a])', '.'));
    expect(result).toMatchObject({
      tree: { start: 0, end: 12, args: [{}, { start: 4, end: 12 }] },
    });
  });

  it.each(['('.repeat(101) + '1' + ')'.repeat(101), '-'.repeat(400) + '1'])(
    'refuses what is too deep',
    (text) => {
      expect(parsed(text)).toContain('too-long');
    },
  );

  it('takes a hundred levels', () => {
    expect(parsed('('.repeat(100) + '1' + ')'.repeat(100))).toBe('1');
  });

  it('never throws', () => {
    const pieces = [
      '1',
      '.',
      ',',
      ';',
      '[a]',
      '[',
      ']',
      '"',
      '(',
      ')',
      '-',
      '%',
      'IF',
      '<',
      '=',
      ' ',
    ];
    let seed = 7;
    const next = (): string => pieces[(seed = (seed * 48271) % 2147483647) % pieces.length];
    for (let i = 0; i < 3000; i++) {
      const text = Array.from({ length: 1 + (i % 12) }, next).join('');
      expect(() => parsed(text, i % 2 ? '.' : ',')).not.toThrow();
    }
  });
});

describe('columnsIn', () => {
  it('has each column once', () => {
    const result = parseExpression(tokensOf('[a] + MIN([b], [a])', '.'));
    expect('tree' in result && [...columnsIn(result.tree)]).toEqual(['a', 'b']);
  });
});
