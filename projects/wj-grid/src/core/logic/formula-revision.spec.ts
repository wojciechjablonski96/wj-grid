import type { ExpressionValue } from './expression-values';
import type { FormulaResult } from './formula-cell';
import { type TestRow, testReader, testRevision, testSheet } from './formula-sheet.testing';
import { FormulaRevision } from './formula-revision';
import { SheetRows } from './sheet-rows';

/** A value, or the code of what is wrong. */
function outcome(result: FormulaResult | null): ExpressionValue | string {
  return result?.problem ? `!${result.problem.code}` : (result?.value ?? null);
}

/** What the cells of `n` show, asked from the first to the last. */
function results(rows: readonly TestRow[], id = 'n'): readonly (ExpressionValue | string)[] {
  const revision = testRevision(rows);
  return rows.map((row) => {
    const result = revision.resultOf(row, id);
    return result ? outcome(result) : (row[id] ?? null);
  });
}

function problemOf(rows: readonly TestRow[], address: number) {
  return testRevision(rows).resultOf(rows[address - 1], 'n')?.problem;
}

describe('the results of formulas', () => {
  it('reads cells of its row, of others and of a range', () => {
    const rows = [
      { x: 1, n: '=[x]*2' },
      { x: 10, n: '=[x]"1"+[x]' },
      { x: 100, n: '=SUM([x]"1":[x]"3")' },
      { x: 1000, n: '=SUM([x]"4":[x]"2", [n]"1")' },
      { x: null, n: '=AVERAGE([x]$"1":[x])' },
    ];
    expect(results(rows)).toEqual([2, 11, 111, 1112, 277.75]);
  });

  it('has nothing for a value', () => {
    const rows = [{ n: 1 }];
    expect(testRevision(rows).resultOf(rows[0], 'n')).toBeNull();
    expect(testRevision(rows).resultOf(rows[0], 'x')).toBeNull();
  });

  it('reads formulas before it, after it and in ranges', () => {
    const rows = [
      { n: '=[n]"3"+1' },
      { n: '=SUM([n]"3":[n]"4")' },
      { n: '=[m]', m: '=5' },
      { n: 7 },
    ];
    expect(results(rows)).toEqual([6, 12, 5, 7]);
  });

  it('gives the kind of its column', () => {
    const rows = [{ t: '="a" & 1', d: '=TODAY()', n: '=""' }, { d: '=MAX([d]"1":[d]"1")' }];
    const revision = testRevision(rows);
    expect(revision.resultOf(rows[0], 't')?.value).toBe('a1');
    expect(revision.resultOf(rows[1], 'd')?.value).toBe('2026-03-01');
    expect(revision.resultOf(rows[0], 'n')?.value).toBeNull();
  });

  it.each(['=SUM([x]"1":[x]"2")', '=AVERAGE([x]"1":[x]"2")', '=MIN([x]"1":[x]"2")'])(
    '%s of blanks is a blank',
    (n) => {
      expect(results([{ n }, {}])[0]).toBeNull();
    },
  );

  it('counts the blanks of a range out', () => {
    expect(results([{ n: '=COUNT([x]"1":[x]"3")' }, { x: 0 }, { x: 3 }])[0]).toBe(2);
  });
});

describe('formulas that are wrong', () => {
  it('says that there is no such row, and where', () => {
    expect(problemOf([{ n: '=1+[x]"gone"' }], 1)).toEqual({
      code: 'key',
      name: 'gone',
      start: 3,
      end: 12,
    });
    expect(problemOf([{ n: '=[x]120' }], 1)).toMatchObject({ code: 'row', name: '120' });
  });

  it('says the first of its own faults', () => {
    expect(problemOf([{ n: '=[x]"gone" + [z]' }], 1)?.code).toBe('key');
    expect(problemOf([{ n: '=[z] + [x]"gone"' }], 1)?.code).toBe('column');
  });

  it('is wrong when it reads a wrong cell, which it names', () => {
    const rows = [
      { n: '=[z]' },
      { n: '=1+[n]"1"' },
      { n: '=SUM([n]"5":[n]"4")' },
      { n: '=[z]' },
      { n: '=IF(1=1, 0, [n]"1")' },
    ];
    expect(problemOf(rows, 2)).toEqual({
      code: 'wrong-cell',
      id: 'n',
      address: 1,
      start: 3,
      end: 9,
    });
    expect(problemOf(rows, 3)).toMatchObject({ code: 'wrong-cell', address: 4 });
    expect(problemOf(rows, 5)).toMatchObject({ code: 'wrong-cell', address: 1 });
  });

  it('names its own row only, without keys', () => {
    const rows: readonly TestRow[] = [{ x: 2, n: '=[x]*2', m: '=[x]"1"' }];
    const sheet = testSheet(new SheetRows(rows, null));
    const revision = new FormulaRevision(sheet, testReader());
    expect(revision.resultOf(rows[0], 'n')?.value).toBe(4);
    expect(revision.resultOf(rows[0], 'm')?.problem?.code).toBe('no-row-ids');
  });
});

describe('circles', () => {
  const ORDERS = [
    [0, 1, 2, 3, 4],
    [4, 3, 2, 1, 0],
    [2, 0, 4, 1, 3],
    [1, 3, 0, 2, 4],
  ];

  it.each(ORDERS)('are found from any cell: %s %s %s %s %s', (...order) => {
    const rows = [
      { n: '=[n]"2"' },
      { n: '=[n]"1"+[n]"3"' },
      { n: '=IF([x]>0, 1, [n]"2")' },
      { n: '=1+[n]"3"' },
      { n: '=[x]' },
    ];
    const revision = testRevision(rows);
    const codes = new Map(order.map((at) => [at, outcome(revision.resultOf(rows[at], 'n'))]));
    expect([0, 1, 2, 3, 4].map((at) => codes.get(at))).toEqual([
      '!circle',
      '!circle',
      '!circle',
      '!wrong-cell',
      null,
    ]);
  });

  it('are at the first reference that leads back', () => {
    expect(problemOf([{ n: '=[x]+[n]' }], 1)).toEqual({ code: 'circle', start: 5, end: 8 });
  });

  it('go through ranges', () => {
    const rows = [{ n: 1 }, { n: '=SUM([n]"1":[n]"3")' }, { n: '=[n]"2"' }, { n: '=[n]"3"' }];
    expect(results(rows)).toEqual([1, '!circle', '!circle', '!wrong-cell']);
  });

  it('are wrong for a cell that reads a range of theirs', () => {
    const rows = [{ n: '=SUM([n]"1":[n]"1")' }, { n: '=SUM([n]"1":[n]"1")' }];
    expect(results(rows)).toEqual(['!circle', '!wrong-cell']);
  });

  it('leave a cell its own fault, and its neighbours in the circle', () => {
    expect(results([{ n: '=[n]"2"+[x]"gone"' }, { n: '=[n]"1"' }])).toEqual(['!key', '!circle']);
  });
});

describe('circles through a formula that reads too many cells', () => {
  it('are found by the cells that it names', () => {
    const rows: TestRow[] = Array.from({ length: 50_001 }, () => ({ x: 1 }));
    const all = '[x]"1":[x]"50001"';
    rows[0] = { n: `=[n]"2"+SUM(${all}, ${all})` };
    rows[1] = { n: '=[n]"1"' };
    expect(results(rows).slice(0, 2)).toEqual(['!too-many-cells', '!circle']);
  });
});

describe('rows outside the sheet', () => {
  const rows = [{ x: 1 }, { x: 2 }];
  const outside = { x: 5, n: '=SUM([x]"1":[x]"2")+[m]', m: '=[x]*2', d: '=[d]' };

  it('are calculated with their own cells', () => {
    const revision = testRevision(rows);
    expect(revision.resultOf(outside, 'n')?.value).toBe(13);
    expect(revision.resultOf(outside, 'm')?.value).toBe(10);
    expect(revision.resultOf(outside, 'x')).toBeNull();
    expect(revision.resultOf(outside, 'd')?.problem?.code).toBe('circle');
  });

  it('cannot be the end of a range', () => {
    const revision = testRevision(rows);
    const total = { n: '=SUM([x]"1":[x])', m: '=[n]' };
    expect(revision.resultOf(total, 'n')?.problem?.code).toBe('no-address');
    expect(revision.resultOf(total, 'm')?.problem).toMatchObject({ id: 'n', address: null });
  });
});

describe('a try', () => {
  const rows = [
    { x: 1, n: '=[x]' },
    { x: 2, n: 5 },
    { x: 3, n: '=[n]"2"' },
  ];

  it('has other cells, and leaves the revision as it is', () => {
    const revision = testRevision(rows);
    const tried = revision.trying([
      { row: rows[1], columnId: 'n', cell: { formula: '=[n]"1"*10' } },
      { row: rows[0], columnId: 'x', cell: 4 },
    ]);
    expect(rows.map((row) => outcome(tried.resultOf(row, 'n')))).toEqual([4, 40, 40]);
    expect(revision.resultOf(rows[1], 'n')).toBeNull();
    expect(revision.resultOf(rows[2], 'n')?.value).toBe(5);
  });

  it('can end a circle or make one', () => {
    const tried = testRevision(rows).trying([
      { row: rows[1], columnId: 'n', cell: { formula: '=[n]"3"' } },
    ]);
    expect(tried.resultOf(rows[1], 'n')?.problem?.code).toBe('circle');
    const ended = tried.trying([{ row: rows[2], columnId: 'n', cell: 1 }]);
    expect(ended.resultOf(rows[1], 'n')?.value).toBe(1);
  });

  it('can be in a row outside the sheet', () => {
    const outside = { x: 7 };
    const tried = testRevision(rows).trying([
      { row: outside, columnId: 'n', cell: { formula: '=[x]+[x]"1"' } },
    ]);
    expect(tried.resultOf(outside, 'n')?.value).toBe(8);
  });
});

describe('the limits', () => {
  it('has 100,000 cells in the ranges of a formula', () => {
    const rows: TestRow[] = Array.from({ length: 50_001 }, () => ({ x: 1 }));
    rows[0] = { x: 1, n: '=SUM([x]"1":[x]"50000", [x]"1":[x]"50000")' };
    rows[1] = { x: 1, n: '=1+SUM([x]"1":[x]"50000", [x]"1":[x]"50001")' };
    const revision = testRevision(rows);
    expect(revision.resultOf(rows[0], 'n')?.value).toBe(100_000);
    expect(revision.resultOf(rows[1], 'n')?.problem).toMatchObject({
      code: 'too-many-cells',
      start: 26,
    });
  });

  it('has 5 million cells in the different ranges of the sheet, and a try comes last', () => {
    const n = (index: number) => `=SUM([x]$"1":[x])+0*${index % 2}`;
    const rows = Array.from({ length: 3200 }, (_, index) => ({ x: 1, n: n(index), m: n(index) }));
    const revision = testRevision(rows);
    // 1 + 2 + … + 3,161 is the last sum below the limit.
    expect(revision.resultOf(rows[3160], 'm')?.value).toBe(3161);
    expect(revision.resultOf(rows[3161], 'n')?.problem?.code).toBe('too-many-cells');
    const cell = { formula: '=SUM([x]"2":[x]"3000")' };
    const tried = revision.trying([{ row: rows[0], columnId: 'n', cell }]);
    expect(tried.resultOf(rows[0], 'n')?.problem?.code).toBe('too-many-cells');
    expect(tried.resultOf(rows[3160], 'n')?.value).toBe(3161);
  });
});

describe('the limits for rows outside the sheet', () => {
  // The ranges of the sheet have 4,997,541 cells, so 2,459 are left.
  const rows = Array.from({ length: 3161 }, () => ({ x: 1, n: '=SUM([x]$"1":[x])' }));
  const pinned = [
    { n: '=SUM([x]"2":[x]"1501")' },
    { n: '=SUM([x]"3":[x]"1502")' },
    { n: '=SUM([x]"2":[x]"2601")' },
  ];

  it.each([
    [0, 1, 2],
    [2, 1, 0],
  ])('do not depend on which is asked first: %s %s %s', (...order) => {
    const revision = testRevision(rows);
    const asked = new Map(order.map((at) => [at, outcome(revision.resultOf(pinned[at], 'n'))]));
    expect([0, 1, 2].map((at) => asked.get(at))).toEqual([1500, 1500, '!too-many-cells']);
  });
});

describe('long sheets', () => {
  it('has a running total of 50,000 rows', () => {
    const rows = Array.from({ length: 50_000 }, (_, index) => ({
      x: 1,
      n: index === 0 ? '=[x]' : `=[n]"${index}"+[x]`,
    }));
    expect(testRevision(rows).resultOf(rows.at(-1)!, 'n')?.value).toBe(50_000);
  });

  it('has the share of one total in 50,000 rows', () => {
    const n = '=[x]/SUM([m]$"1":[m]$"50000")';
    const rows = Array.from({ length: 50_000 }, () => ({ x: 1, m: '=[x]', n }));
    const revision = testRevision(rows);
    expect(rows.every((row) => revision.resultOf(row, 'n')?.value === 1 / 50_000)).toBe(true);
  });
});
