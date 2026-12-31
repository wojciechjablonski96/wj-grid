import { type Signal, type WritableSignal, computed, signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_FORMULAS_EN, WJ_GRID_FORMULAS_IT } from '../../core/i18n/formula-texts';
import { WJ_GRID_EN, WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import type { NamedColumn } from '../../core/logic/expression-notation';
import { type ResolvedColumn, resolveColumn } from '../../core/logic/resolve-column';
import { formulaColumns } from './formula-columns';
import { SheetResults } from './sheet-results';
import type { SheetSide } from './sheet-source';

/* The columns that have results in place of formulas (#887); on a grid: grid/formulas.spec.ts. */

interface Line {
  readonly id: number;
  readonly amount: Date | number | string | null;
  readonly name?: string;
}
type Column = WjGridColumn<unknown>;

const AMOUNT: WjGridColumn<Line> = {
  id: 'amount',
  header: 'Amount',
  field: 'amount',
  type: 'number',
  formulas: true,
};
const NAME: WjGridColumn<Line> = { id: 'name', header: 'Name', field: 'name' };
const RATE: WjGridColumn<Line> = { id: 'rate', header: 'Rate', type: 'number', value: () => 3 };

interface Sheet {
  readonly rows: WritableSignal<readonly Line[]>;
  readonly columns: Signal<readonly Column[]>;
  /** The column with this id, as the grid reads it. */
  readonly column: (id: string) => ResolvedColumn<unknown>;
  readonly amounts: () => readonly unknown[];
}

interface Given {
  readonly columns?: readonly WjGridColumn<Line>[];
  readonly calculated?: readonly NamedColumn[];
  readonly set?: typeof WJ_GRID_EN;
  readonly hasRowId?: boolean;
}

function sheetOf(lines: readonly Line[], given: Given = {}): Sheet {
  const { columns = [AMOUNT, NAME, RATE], calculated = [], set = WJ_GRID_EN } = given;
  const rows = signal(lines);
  const side: SheetSide = {
    appColumns: signal(columns as readonly Column[]),
    calculated: signal(calculated),
    rows,
    rowId: signal(given.hasRowId === false ? null : (row) => (row as Line).id),
    intl: { locale: signal(set.locale), texts: signal(set.texts) },
  };
  const results = new SheetResults(side);
  const words = set === WJ_GRID_IT ? WJ_GRID_FORMULAS_IT : WJ_GRID_FORMULAS_EN;
  const made = computed(() => formulaColumns(side.appColumns(), results, () => words));
  const column = (id: string): ResolvedColumn<unknown> =>
    resolveColumn(
      made().find((candidate) => candidate.id === id)!,
      set.locale,
      set.texts,
    );
  const amounts = (): readonly unknown[] => rows().map((row) => column('amount').value(row));
  return { rows, columns: made, column, amounts };
}

const line = (id: number, amount: Line['amount'], name?: string): Line => ({ id, amount, name });

describe('formulaColumns (#887, D23)', () => {
  it('leaves the columns as they are when none has formulas', () => {
    const plain = [NAME, RATE];
    const { columns } = sheetOf([line(1, 1)], { columns: plain });
    expect(columns()).toBe(plain);
  });

  it('replaces only those with formulas, whatever the rows are', () => {
    const { columns, rows } = sheetOf([line(1, '=[rate] * 2')]);
    const before = columns();
    expect(before[0]).not.toBe(AMOUNT);
    expect(before.slice(1)).toEqual([NAME, RATE]);
    rows.set([line(1, '=[rate] * 4')]);
    expect(columns()).toBe(before);
  });

  it('gives the results, and the values of the cells without a formula', () => {
    const { amounts } = sheetOf([line(1, 5), line(2, '=[amount]"1" + [rate]'), line(3, null)]);
    expect(amounts()).toEqual([5, 8, null]);
  });

  it('says what the cell has, and whether it is wrong', () => {
    const lines = [line(1, 5), line(2, '=[rate]'), line(3, '=[rate]"9"')];
    const { column } = sheetOf(lines);
    const amount = column('amount');
    expect(lines.map((row) => amount.stored(row))).toEqual([5, '=[rate]', '=[rate]"9"']);
    expect(lines.map((row) => amount.isWrong(row))).toEqual([false, false, true]);
  });

  it('asks the `cellError` of the app where no formula is wrong', () => {
    const lines = [line(1, 5), line(2, '=1'), line(3, '=1 +')];
    const errors = { ...AMOUNT, cellError: ({ id }: Line) => (id < 4 ? `Too low ${id}` : null) };
    const { column } = sheetOf(lines, { columns: [errors] });
    const said = lines.map((row) => column('amount').source.cellError!(row));
    expect(said.slice(0, 2)).toEqual(['Too low 1', 'Too low 2']);
    expect(said[2]).toContain('Cannot be calculated');
  });

  it.each([
    ['=[rate]"9"', 'there is no row “9”'],
    ['=[double] * 2', '“Double” is a calculated column'],
    ['=[amount]"2"', 'this formula reads itself'],
    ['=[amount]"3"', 'Amount]3 cannot be calculated'],
  ])('says why %s is wrong', (formula, why) => {
    const wrong = line(2, formula);
    const { column } = sheetOf([line(1, 1), wrong, line(3, '=1 +')], {
      calculated: [{ id: 'double', header: 'Double' }],
    });
    expect(column('amount').source.cellError!(wrong)).toContain(why);
  });

  it('says it in the words given, with the decimal sign of the grid', () => {
    const wrong = line(1, '=1.5 "a"');
    const { column } = sheetOf([wrong], { set: WJ_GRID_IT });
    expect(column('amount').source.cellError!(wrong)).toContain('Non si può calcolare');
  });

  it('names other rows only with a `rowId`', () => {
    const rows = [line(1, 1), line(2, '=[amount]"1"'), line(3, '=[rate]')];
    const { column, amounts } = sheetOf(rows, { hasRowId: false });
    expect(amounts()).toEqual([1, null, 3]);
    expect(column('amount').source.cellError!(rows[1])).toContain('“rowId”');
  });
});

describe('a revision of the sheet (#887, D22)', () => {
  it('is made once for all the cells, and again after a change', () => {
    const value = vi.fn((row: Line) => row.id);
    const { amounts, rows } = sheetOf([line(1, '=[key]'), line(2, '=[key] + [key]"1"')], {
      columns: [AMOUNT, { id: 'key', header: 'Key', type: 'number', value }],
    });
    expect(amounts()).toEqual([1, 3]);
    expect(amounts()).toEqual([1, 3]);
    expect(value).toHaveBeenCalledTimes(2);
    rows.set([line(5, '=[key]')]);
    expect(amounts()).toEqual([5]);
    expect(value).toHaveBeenCalledTimes(3);
  });

  it('does not read the columns that no formula names', () => {
    const value = vi.fn(() => 1);
    const { amounts } = sheetOf([line(1, '=1 + 1')], {
      columns: [AMOUNT, { id: 'other', header: 'Other', type: 'number', value }],
    });
    expect(amounts()).toEqual([2]);
    expect(value).not.toHaveBeenCalled();
  });

  it('gives a row outside the sheet its own cells, and those of the sheet that it names', () => {
    const rate = signal(3);
    const outside = line(9, '=[amount]"1" + [rate]"1" + [rate]');
    const { column, amounts } = sheetOf([line(1, 5)], {
      columns: [AMOUNT, { ...RATE, value: ({ id }) => (id === 9 ? 100 : rate()) }],
    });
    expect(amounts()).toEqual([5]);
    const own = computed(() => column('amount').value(outside));
    expect(own()).toBe(108);
    rate.set(4);
    expect(own()).toBe(109);
    expect(amounts()).toEqual([5]);
  });

  it('gives a row outside the sheet a new result for a signal that only its cells read', () => {
    const rate = signal(3);
    const outside = line(9, '=[rate] * 2');
    const { column } = sheetOf([line(1, 5)], {
      columns: [AMOUNT, { ...RATE, value: ({ id }) => (id === 9 ? rate() : 1) }],
    });
    const own = computed(() => column('amount').value(outside));
    expect(own()).toBe(6);
    rate.set(4);
    expect(own()).toBe(8);
    expect(column('amount').value(outside)).toBe(8);
  });

  it('gives a day as a text, also among dates', () => {
    const format = vi.fn((day: unknown) => String(day instanceof Date));
    const DUE: WjGridColumn<Line> = { ...AMOUNT, type: 'date', format };
    const { column, amounts } = sheetOf(
      [line(1, new Date(2026, 11, 31)), line(2, '=[amount]"1" + 1')],
      { columns: [DUE] },
    );
    expect(amounts()[1]).toBe('2027-01-01');
    expect(column('amount').text(line(2, '=[amount]"1" + 1'))).toBe('false');
    expect(format).toHaveBeenCalledWith('2027-01-01', expect.anything());
  });

  it('reads a text as it is shown', () => {
    const NOTE: WjGridColumn<Line> = { ...AMOUNT, type: 'text' };
    const { amounts } = sheetOf([line(1, '=[name] & "!"', 'Lamp')], {
      columns: [NOTE, { ...NAME, format: (value) => `<${value}>` }],
    });
    expect(amounts()).toEqual(['<Lamp>!']);
  });
});
