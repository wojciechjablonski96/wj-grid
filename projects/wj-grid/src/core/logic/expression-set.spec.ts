import { expressionFunctions } from './expression-functions';
import { storedTokens } from './expression-notation';
import { type ExpressionColumn, checkExpressions } from './expression-set';
import { type ExpressionKind, type ExpressionValue, cellReader } from './expression-values';

type Row = Readonly<Record<string, unknown>>;

const KINDS: Record<string, ExpressionKind> = {
  n: 'number',
  m: 'number',
  t: 'text',
  u: 'text',
  d: 'date',
  e: 'date',
  y: 'boolean',
};
const functions = expressionFunctions({ locale: 'en', yes: 'Yes', no: 'No', today: '2026-03-01' });
const columns = new Map<string, ExpressionColumn<Row>>(
  Object.entries(KINDS).map(([id, kind]) => [
    id,
    {
      kind,
      value: cellReader<Row>(
        kind,
        (row) => row[id],
        (row) => String(row[id]),
      ),
    },
  ]),
);

function checkAll(expressions: Record<string, string>) {
  const entries = Object.entries(expressions).map(([id, text]) => ({
    id,
    tokens: storedTokens(text),
  }));
  return checkExpressions(entries, columns, functions);
}

function result(text: string, row: Row = {}): ExpressionValue | string {
  const checked = checkAll({ it: text }).get('it')!;
  return 'problem' in checked ? `wrong: ${checked.problem.code}` : checked.value(row);
}

function kindOf(text: string): string {
  const checked = checkAll({ it: text }).get('it')!;
  return 'problem' in checked ? `wrong: ${checked.problem.code}` : checked.kind;
}

describe('the numbers of an expression', () => {
  it.each([
    ['1 + 2 * 3', 7],
    ['7 / 2 - 1', 2.5],
    ['200 * 22%', 44],
    ['-(1 + 2)', -3],
    ['ABS(-2)', 2],
    ['MIN(3, 1, 2)', 1],
    ['MAX(3, 1, 2)', 3],
    ['ROUND(2.5)', 3],
    ['ROUND(-2.5)', -3],
    ['ROUND(1.005, 2)', 1.01],
    ['ROUND(1234, -2)', 1200],
    ['ROUND(1.26, 1.9)', 1.3],
    ['ROUND(2, 400)', 2],
    ['ROUND(1234, -400)', 0],
    ['ROUND(9007199254740991)', 9007199254740991],
    ['1 / 0', null],
    ['0 / 0', null],
    ['9'.repeat(400), null],
    ['0.1 + 0.2 = 0.3', true],
    ['0.1 + 0.2 > 0.3', false],
    ['0.1 + 0.2 <= 0.3', true],
    ['1 < 2', true],
    ['2 <> 2', false],
  ])('%s', (text, value) => {
    expect(result(text)).toBe(value);
  });

  it('is never a negative zero', () => {
    expect(Object.is(result('-0'), 0)).toBe(true);
  });
});

describe('the functions that take many values (#887, D11)', () => {
  it.each([
    ['SUM(1, 2, 3.5)', 6.5],
    ['SUM(1, "", 2)', 3],
    ['SUM("", "")', null],
    ['SUM(1, 1 / 0)', 1],
    ['AVERAGE(1, 2, "", 6)', 3],
    ['AVERAGE("", "")', null],
    ['COUNT(1, "", "a", 1 = 1, TODAY())', 4],
    ['COUNT("", "")', 0],
    ['MIN(3, "", 2)', 2],
    ['MAX("", "")', null],
    ['MAX(-3, -2)', -2],
    ['MIN(DATE(2026, 2, 1), DATE(2026, 1, 1))', '2026-01-01'],
    [`SUM(${'9'.repeat(308)}, ${'9'.repeat(308)})`, null],
  ])('%s', (text, value) => {
    expect(result(text)).toBe(value);
  });

  it.each([
    ['SUM(1)', 'wrong: arguments'],
    ['AVERAGE(1)', 'wrong: arguments'],
    ['COUNT("a")', 'wrong: arguments'],
    ['SUM(1, "a")', 'wrong: kind'],
    ['AVERAGE(TODAY(), TODAY())', 'wrong: kind'],
    ['MAX(1, TODAY())', 'wrong: kind'],
  ])('%s is wrong', (text, value) => {
    expect(result(text)).toBe(value);
  });
});

describe('the other rows, in a calculated column (#887, D11)', () => {
  it.each([
    ['[n]12', 'other-rows', 0, 5],
    ['1 + [n]$12', 'other-rows', 4, 10],
    ['[n]$"k"', 'other-rows', 0, 7],
    ['SUM([n]1:[n]5)', 'other-rows', 4, 13],
    ['SUM([n]:[n])', 'other-rows', 4, 11],
    ['[n]1:[m]2', 'range', 0, 9],
    // Most likely a forgotten `&`, so it says that the text cannot be there.
    ['[t]" kg"', 'unexpected', 3, 8],
  ])('%s is wrong', (text, code, start, end) => {
    expect(checkAll({ it: text }).get('it')).toEqual({ problem: { code, start, end } });
  });
});

it('makes no circle through other rows, which a calculated column cannot read', () => {
  const checked = checkAll({ a: '[b]1', b: '[a]', c: 'SUM([c]1:[c]2)' });
  const codes = [...checked.values()].map((one) => 'problem' in one && one.problem.code);
  expect(codes).toEqual(['other-rows', 'wrong-column', 'other-rows']);
});

describe('the texts of an expression', () => {
  it.each([
    ['"a" & "b"', 'ab'],
    ['1234.5 & " kg"', '1234.5 kg'],
    ['DATE(2026, 1, 5) & ""', 'Jan 5, 2026'],
    ['(1 = 1) & "!"', 'Yes!'],
    ['"" & ""', null],
    ['0.0001 & ""', '0.0001'],
    ['1234.56789 & ""', '1234.56789'],
    ['(0.1 + 0.2) & ""', '0.3'],
    ['9007199254740991 & ""', '9007199254740991'],
    ['(1.0001 & "") = "1"', false],
    ['"Città" = "CITTA"', true],
    ['"007" = "7"', false],
    ['"item 9" < "item 10"', true],
    ['"b" > "A"', true],
    ['"Città" <= "citta"', true],
    ['"Città" >= "citta"', true],
    ['"citta" < "Città"', false],
  ])('%s', (text, value) => {
    expect(result(text)).toBe(value);
  });
});

describe('the dates of an expression', () => {
  it.each([
    ['TODAY()', '2026-03-01'],
    ['TODAY() - 1', '2026-02-28'],
    ['TODAY() + 1.9', '2026-03-02'],
    ['TODAY() - DATE(2025, 3, 1)', 365],
    ['DATE(2026, 13, 1)', '2027-01-01'],
    ['DATE(2026, 3, 0)', '2026-02-28'],
    ['DATE(99, 1, 1)', '0099-01-01'],
    ['DATE(10000, 1, 1)', null],
    ['DATE(9999, 12, 31) + 1', null],
    ['DATE(0, 1, 1)', null],
    ['YEAR(TODAY()) * 100 + MONTH(TODAY())', 202603],
    ['DAY(TODAY())', 1],
    ['MAX(TODAY(), DATE(2027, 1, 1))', '2027-01-01'],
    ['TODAY() > DATE(2026, 2, 28)', true],
  ])('%s', (text, value) => {
    expect(result(text)).toBe(value);
  });

  it('counts days of the calendar when the clock changes', () => {
    expect(result('DATE(2026, 11, 1) - DATE(2026, 3, 1)')).toBe(245);
  });
});

describe('a blank', () => {
  it.each([
    ['[n] + 1', null],
    ['-[n]', null],
    ['[n]%', null],
    ['ROUND([n], 2)', null],
    ['ROUND(1.5, [n])', null],
    ['YEAR([d])', null],
    ['[d] + 1', null],
    ['MIN([n], 2)', 2],
    ['MAX([n], [m])', null],
    ['[t] & "x"', 'x'],
    ['[n] = [m]', true],
    ['[n] = 0', false],
    ['[n] <> 0', true],
    ['[n] <> [m]', false],
    ['[n] < 1', false],
    ['[n] <= [m]', false],
    ['[n] = ""', true],
    ['ISBLANK([n])', true],
    ['ISBLANK("")', true],
    ['ISBLANK(0)', false],
    ['IF([y], 1, 2)', 2],
    ['NOT([y])', true],
    ['AND(1 = 1, [y])', false],
    ['OR([y], 1 = 1)', true],
    ['IF(1 = 2, 1)', null],
    ['IF(1 = 1, "", 5)', null],
  ])('%s', (text, value) => {
    expect(result(text)).toBe(value);
  });
});

describe('the value of a cell', () => {
  it('is blank when it is not of the kind of its column', () => {
    const row = { n: '12', d: 'soon', y: 'yes', t: '' };
    for (const id of ['n', 'd', 'y', 't']) {
      expect(result(`[${id}]`, row)).toBeNull();
    }
    expect(result('[n]', { n: Number.NaN })).toBeNull();
    expect(result('[n]', { n: Infinity })).toBeNull();
  });

  it('is a day for a date, and a number for a bigint', () => {
    expect(result('[d]', { d: new Date(2026, 0, 5, 23) })).toBe('2026-01-05');
    expect(result('[n] + 1', { n: 2n })).toBe(3);
    expect(result('[d]', { d: '0099-02-03' })).toBe('0099-02-03');
  });
});

describe('the kinds of an expression', () => {
  it.each([
    ['[n] * 2', 'number'],
    ['[t] & [n]', 'text'],
    ['[d] - 7', 'date'],
    ['[d] - [e]', 'number'],
    ['[n] > 1', 'boolean'],
    ['IF([y], "", [n])', 'number'],
    ['IF([y], [d], "")', 'date'],
    ['IF([y], "", "")', 'text'],
    ['IF([y], IF([y], "", ""), 5)', 'number'],
    ['IF([y], IF([y], ""), [d])', 'date'],
    ['""', 'text'],
    ['[t] * 2', 'wrong: kind'],
    ['1 + [d]', 'wrong: kind'],
    ['[d] + [e]', 'wrong: kind'],
    ['[n] = [t]', 'wrong: kind'],
    ['[y] < [y]', 'wrong: kind'],
    ['IF([n], 1, 2)', 'wrong: kind'],
    ['IF([y], 1, "a")', 'wrong: kind'],
    ['MIN(1, [d])', 'wrong: kind'],
    ['MIN(1)', 'wrong: arguments'],
    ['TODAY(1)', 'wrong: arguments'],
    ['TOTAL(1, 2)', 'wrong: function'],
    ['constructor(1)', 'wrong: function'],
    ['[x]', 'wrong: column'],
    ['1 +', 'wrong: missing-value'],
  ])('%s: %s', (text, kind) => {
    expect(kindOf(text)).toBe(kind);
  });

  it('says what was expected, and where', () => {
    expect(checkAll({ it: '2 * [t]' }).get('it')).toEqual({
      problem: { code: 'kind', expected: ['number'], found: 'text', start: 4, end: 7 },
    });
    expect(checkAll({ it: '[d] - [t]' }).get('it')).toMatchObject({
      problem: { expected: ['number', 'date'] },
    });
    expect(checkAll({ it: 'ROUND()' }).get('it')).toMatchObject({
      problem: { code: 'arguments', name: 'ROUND', atLeast: 1, atMost: 2 },
    });
  });
});

describe('expressions that use each other', () => {
  it('have the value of the others, whatever their order', () => {
    const checked = checkAll({ gross: '[net] * 2', net: '[n] * 10' });
    const gross = checked.get('gross')!;
    expect('value' in gross && gross.value({ n: 3 })).toBe(60);
  });

  it('cannot go in a circle', () => {
    const checked = checkAll({ a: '1 + [b]', b: '[c]', c: '[a]', own: '[own]', out: '[a]' });
    const codes = [...checked].map(([id, it]) =>
      ['problem' in it && it.problem.code, id].join(' '),
    );
    expect(codes).toEqual(['circle a', 'circle b', 'circle c', 'circle own', 'wrong-column out']);
    expect(checked.get('a')).toMatchObject({ problem: { start: 4, end: 7 } });
  });

  it('are wrong with a wrong one', () => {
    expect(checkAll({ a: '[t] * 2', b: '[a] & "x"' }).get('b')).toEqual({
      problem: { code: 'wrong-column', id: 'a', start: 0, end: 3 },
    });
  });

  it('cannot make too much work', () => {
    const expressions: Record<string, string> = { c0: '[n]' };
    for (let i = 1; i < 40; i++) {
      expressions[`c${i}`] = `[c${i - 1}] + [c${i - 1}]`;
    }
    const checked = [...checkAll(expressions).values()];
    const first = checked.findIndex((it) => 'problem' in it);
    expect(first).toBeLessThan(10);
    expect(checked[first]).toMatchObject({ problem: { code: 'too-long' } });
  });

  it.each(['+1', '%'])('can be long, and use each other fifty times, with %s', (piece) => {
    const long = piece.repeat(Math.floor(990 / piece.length));
    const chain = Array.from({ length: 50 }, (_, i) => [
      `c${i}`,
      `${i < 49 ? `[c${i + 1}]` : '1'}${long}`,
    ]);
    const checked = checkAll(Object.fromEntries(chain));
    expect(checked.get('c49')).toHaveProperty('value');
    expect([...checked.values()].filter((it) => 'problem' in it).length).toBeGreaterThan(40);
  });

  it('are fifty at most', () => {
    const many = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`c${i}`, '1']));
    const checked = checkAll(many);
    expect(checked.get('c49')).toHaveProperty('value');
    expect(checked.get('c50')).toMatchObject({ problem: { code: 'too-many' } });
  });

  it('cannot use one that is over the fifty', () => {
    const chain = Array.from({ length: 5000 }, (_, i) => [`c${i}`, `[c${i + 1}]`]);
    const checked = checkAll(Object.fromEntries(chain));
    expect(checked.get('c49')).toMatchObject({ problem: { code: 'wrong-column', id: 'c50' } });
  });
});

describe('a row with a wrong cell (#887, D13)', () => {
  /** Its `n` and `m` are wrong where the row names them. */
  const wrongIn = (row: Row, id: string): boolean => String(row['wrong'] ?? '').includes(id);
  const sheet = new Map(
    [...columns].map(([id, column]) => [
      id,
      id === 't' ? column : { ...column, isWrong: (row: Row) => wrongIn(row, id) },
    ]),
  );
  const expressions = { sum: '[n] + [m]', twice: '[sum] * 2', other: '[t] & "!"' };
  const results = checkExpressions(
    Object.entries(expressions).map(([id, text]) => ({ id, tokens: storedTokens(text) })),
    sheet,
    functions,
  );
  const read = (id: string, row: Row) => {
    const checked = results.get(id)!;
    return 'problem' in checked
      ? checked.problem.code
      : [checked.value(row), checked.wrongIn?.(row) ?? null];
  };

  it('is a blank, and names the first wrong column of the text', () => {
    expect(read('sum', { n: 1, m: 2 })).toEqual([3, null]);
    expect(read('sum', { n: 1, m: 2, wrong: 'm' })).toEqual([null, 'm']);
    expect(read('sum', { n: 1, m: 2, wrong: 'mn' })).toEqual([null, 'n']);
  });

  it('is so in the columns that use the column as well', () => {
    expect(read('twice', { n: 1, m: 2 })).toEqual([6, null]);
    expect(read('twice', { n: 1, m: 2, wrong: 'm' })).toEqual([null, 'sum']);
  });

  it('changes nothing in a column that does not name it', () => {
    expect(read('other', { t: 'a', wrong: 'nm' })).toEqual(['a!', null]);
    expect(results.get('other')).toMatchObject({ wrongIn: null });
  });

  it('is wrong also where the value would not need the cell', () => {
    const [[, checked]] = checkExpressions(
      [{ id: 'it', tokens: storedTokens('IF([y], 1, [n])') }],
      sheet,
      functions,
    );
    expect('value' in checked && checked.value({ y: true, n: 1, wrong: 'n' })).toBeNull();
  });
});
