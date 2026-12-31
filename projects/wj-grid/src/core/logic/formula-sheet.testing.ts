import { expressionFunctions } from './expression-functions';
import type { ExpressionKind, ExpressionValue } from './expression-values';
import { FormulaReader } from './formula-reader';
import { FormulaRevision } from './formula-revision';
import type { FormulaSheet, SheetCell, SheetColumn } from './formula-sheet';
import { isFormula } from './formula-text';
import { SheetRows } from './sheet-rows';

/** A row of a test, with a value or the stored text of a formula by the id of each column. */
export type TestRow = Readonly<Record<string, ExpressionValue | undefined>>;

/** `n`, `m` and `x` have numbers, `t` texts and `d` days; `x` has no formulas. */
export const TEST_KINDS: ReadonlyMap<string, ExpressionKind> = new Map([
  ['n', 'number'],
  ['m', 'number'],
  ['x', 'number'],
  ['t', 'text'],
  ['d', 'date'],
]);

const FUNCTIONS = { locale: 'en', yes: 'Yes', no: 'No', today: '2026-03-01' };

export function testReader(): FormulaReader {
  return new FormulaReader(TEST_KINDS, expressionFunctions(FUNCTIONS));
}

export function testSheet(rows: SheetRows<TestRow>): FormulaSheet<TestRow> {
  const columns = new Map(
    [...TEST_KINDS].map(([id, kind]): [string, SheetColumn<TestRow>] => {
      const cell = (row: TestRow): SheetCell => testCell(row[id] ?? null, id);
      return [id, { id, kind, cells: rows.all.map(cell), cell }];
    }),
  );
  return {
    rows,
    formulaColumns: [...columns.values()].filter(({ id }) => id !== 'x'),
    columnOf: (id) => columns.get(id),
  };
}

export function testCell(value: ExpressionValue, id = 'n'): SheetCell {
  return id !== 'x' && isFormula(value) ? { formula: value } : value;
}

export function testRevision(
  rows: readonly TestRow[],
  reader = testReader(),
): FormulaRevision<TestRow> {
  // The keys of long sheets are made once, not searched.
  const keys = new Map(rows.map((row, index) => [row, String(row['key'] ?? index + 1)]));
  return new FormulaRevision(testSheet(new SheetRows(rows, (row) => keys.get(row) ?? '')), reader);
}
