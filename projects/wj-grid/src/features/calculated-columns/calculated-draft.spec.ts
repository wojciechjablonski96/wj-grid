import { signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_CALCULATED_EN } from '../../core/i18n/calculated-texts';
import { WJ_GRID_EN, WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import {
  type CalculatedDraft,
  checkDraft,
  nameProblem,
  newId,
  rowLine,
  totalsOf,
} from './calculated-draft';
import { type Calculation, type ChangeColumn, calculationOf } from './calculation';

/* What is written in the dialog, checked (#886, D12, D13). */

interface Line {
  readonly price: number | null;
  readonly note?: string;
}

const COLUMNS: readonly WjGridColumn<Line>[] = [
  { id: 'price', header: 'Price', field: 'price', type: 'number' },
  { id: 'note', header: 'Note', field: 'note' },
];
const DOUBLE = { id: 'double', header: 'Double', expression: '[price] * 2' };

interface Given {
  readonly list?: readonly WjGridCalculatedColumn[];
  readonly set?: typeof WJ_GRID_EN;
  readonly change?: ChangeColumn;
}

function calculation({ list = [DOUBLE], set = WJ_GRID_EN, change }: Given = {}): Calculation {
  return calculationOf(
    {
      appColumns: signal(COLUMNS as readonly WjGridColumn<unknown>[]),
      list: signal(list),
      isRemote: signal(false),
      isPinnedRow: () => false,
      intl: { locale: signal(set.locale), texts: signal(set.texts) },
    },
    { texts: WJ_GRID_CALCULATED_EN, change: change ?? ((column) => column) },
  );
}

const draft = (expression: string, more: Partial<CalculatedDraft> = {}): CalculatedDraft => ({
  id: 'new',
  header: 'New',
  expression,
  ...more,
});

describe('checkDraft (#886, D13)', () => {
  it('gives the text to store, and the kind', () => {
    const checked = checkDraft(draft(' = [Price] * [double]', { aggregate: 'sum' }), calculation());
    expect(checked).toMatchObject({
      kind: 'number',
      entry: { id: 'new', header: 'New', expression: '[price] * [double]', aggregate: 'sum' },
    });
  });

  it('reads the decimal sign of the language', () => {
    const checked = checkDraft(draft('ROUND([Price]; 1) * 1,5'), calculation({ set: WJ_GRID_IT }));
    expect(checked).toMatchObject({ entry: { expression: 'ROUND([price], 1) * 1.5' } });
  });

  it('says what is wrong, at its place in the text as it is shown', () => {
    expect(checkDraft(draft('[Price] * [Prise]'), calculation())).toEqual({
      problem: { message: 'There is no column “Prise”', start: 10, end: 17 },
    });
    expect(checkDraft(draft('[Price] *'), calculation())).toEqual({
      problem: { message: 'A value is missing after “*”', start: 9, end: 9 },
    });
  });

  it('finds a circle through the other columns, in place of what the column was', () => {
    const list = [DOUBLE, { id: 'more', header: 'More', expression: '[double] + 1' }];
    const checked = checkDraft(draft('[More]', { id: 'double' }), calculation({ list }));
    expect(checked).toMatchObject({
      problem: { message: 'The column would be calculated from itself' },
    });
  });

  it('refuses one more than 50', () => {
    const list = Array.from({ length: 50 }, (_, i) => ({ ...DOUBLE, id: `c${i}` }));
    expect(checkDraft(draft('1'), calculation({ list }))).toHaveProperty('problem');
  });
});

describe('rowLine (#886, D13)', () => {
  function line(expression: string, row: Line, given?: Given): string {
    const made = calculation(given);
    const checked = checkDraft(draft(expression), made);
    if ('problem' in checked) {
      throw new Error(checked.problem.message);
    }
    return rowLine(checked, row, made);
  }

  it('is the value as the cell would show it', () => {
    expect(line('[Price] * 1000', { price: 1.5 })).toBe('First row: 1,500');
    const change: ChangeColumn = (column) => ({ ...column, format: (value) => `${value} €` });
    expect(line('[Price]', { price: 3 }, { change })).toBe('First row: 3 €');
  });

  it('says that it is blank', () => {
    expect(line('[Price]', { price: null })).toBe('First row: blank');
    expect(line('[Note] & " "', { price: 1, note: '' })).toBe('First row: blank');
  });
});

describe('nameProblem (#886, D12)', () => {
  const problem = (header: string, id = 'new', given?: Given): string =>
    nameProblem(draft('1', { id, header }), calculation(given));

  it('wants a name that no other column has, whatever the case', () => {
    expect(problem('  ')).toBe('Write a name');
    expect(problem(' price ')).toBe('There is already a column “price”');
    expect(problem('DOUBLE')).toBe('There is already a column “DOUBLE”');
    expect(problem('Margin')).toBe('');
  });

  it('lets a column keep its name, also when the app gave it to one of its own', () => {
    const list = [{ ...DOUBLE, header: 'Price' }];
    expect(problem('Price', 'double', { list })).toBe('');
    expect(problem('double', 'double')).toBe('');
  });
});

describe('totalsOf (#886, D12)', () => {
  it('has those that suit the kind', () => {
    expect(totalsOf('number')).toEqual(['sum', 'average', 'min', 'max', 'count']);
    expect(totalsOf('date')).toEqual(['min', 'max', 'count']);
    expect(totalsOf('text')).toEqual(['count']);
    expect(totalsOf('boolean')).toEqual(['count']);
    expect(totalsOf(null)).toEqual(totalsOf('number'));
  });
});

describe('newId', () => {
  it('is one that no column has', () => {
    expect(newId(new Set(), 36)).toBe('calculated-10');
    expect(newId(new Set(['calculated-10', 'calculated-11']), 36)).toBe('calculated-12');
  });
});
