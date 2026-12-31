import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type BlockCell, blockOutcomes } from './cell-block';
import { type FormulaBlocks, type FormulaReading, NO_FORMULAS } from './formula-writing';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly total: number | string | null;
}

const validate = vi.fn((value: unknown) => (value === 13 ? 'Not thirteen' : null));
const TOTAL = resolveColumn(
  {
    id: 'total',
    header: 'Total',
    field: 'total',
    type: 'number',
    formulas: true,
    validate,
  } satisfies WjGridColumnBase<Row>,
  'en',
  WJ_GRID_EN.texts,
);

beforeEach(() => {
  validate.mockClear();
});

const formula = (row: Row): BlockCell<Row> => ({ row, column: TOTAL, content: { text: '=…' } });
const value = (row: Row, given: unknown): BlockCell<Row> => ({
  row,
  column: TOTAL,
  content: { value: given },
});

function blocks(...readings: readonly Partial<FormulaReading>[]): FormulaBlocks {
  return {
    ...NO_FORMULAS,
    readBlock: vi.fn(() =>
      readings.map((reading) => ({ stored: null, result: null, problem: null, ...reading })),
    ),
  };
}

describe('blockOutcomes (#887, D7, D9, D16)', () => {
  it('writes the text of a formula, over what the row holds', () => {
    const row = { total: '=1' };
    expect(blockOutcomes([formula(row)], blocks({ stored: '=2', result: 2 }))).toEqual([
      { row, columnId: 'total', value: '=2', previous: '=1' },
    ]);
  });

  it('asks the app about the result, and about no blank one', () => {
    const cells = [formula({ total: 1 }), formula({ total: 1 })];
    const outcomes = blockOutcomes(
      cells,
      blocks({ stored: '=6 + 7', result: 13 }, { stored: '=[a]', result: null }),
    );
    expect(outcomes).toEqual(['refused', expect.objectContaining({ value: '=[a]' })]);
    expect(validate.mock.calls).toEqual([[13, cells[0].row]]);
  });

  it('asks about a value that empties a cell, as always', () => {
    blockOutcomes([value({ total: 1 }, null)], NO_FORMULAS);
    expect(validate).toHaveBeenCalledOnce();
  });

  it('leaves alone the cell that has the same formula, not one with its result', () => {
    const cells = [formula({ total: '=2' }), formula({ total: 2 }), value({ total: '=2' }, 2)];
    const reading = { stored: '=2', result: 2 };
    const [same, ...changed] = blockOutcomes(cells, blocks(reading, reading, {}));
    expect(same).toBe('same');
    expect(changed).toEqual([
      expect.objectContaining({ value: '=2' }),
      expect.objectContaining({ value: 2, previous: '=2' }),
    ]);
  });

  it('refuses each formula where nothing is calculated', () => {
    const cells = [formula({ total: 1 }), value({ total: 1 }, 2)];
    expect(blockOutcomes(cells, NO_FORMULAS)).toEqual([
      'refused',
      expect.objectContaining({ value: 2 }),
    ]);
  });

  it('reads the formulas with the whole block, and nothing in one of values', () => {
    const formulas = blocks({ stored: '=2' }, {});
    blockOutcomes([value({ total: 1 }, 2)], formulas);
    expect(formulas.readBlock).not.toHaveBeenCalled();
    blockOutcomes([formula({ total: 1 }), value({ total: 1 }, 2)], formulas);
    expect(formulas.readBlock).toHaveBeenCalledExactlyOnceWith([
      { row: { total: 1 }, columnId: 'total', content: { text: '=…' } },
      { row: { total: 1 }, columnId: 'total', content: { value: 2 } },
    ]);
  });
});
