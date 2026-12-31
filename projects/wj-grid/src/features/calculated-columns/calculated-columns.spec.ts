import { signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import { WJ_GRID_CALCULATED_EN } from '../../core/i18n/calculated-texts';
import { WJ_GRID_EN, WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import { resolveColumn } from '../../core/logic/resolve-column';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import { calculatedColumns } from './calculated-columns';
import { type ChangeColumn, repeatedIds } from './calculation';

/* The columns made from the list (#886, D2, D5, D9, D10, D15); on a grid: grid/calculated-columns.spec.ts. */

interface Line {
  readonly price: number | null;
  readonly name: string;
  readonly day: string;
}
type Column = WjGridColumn<unknown>;

const LINE: Line = { price: 1234.5, name: 'Lamp', day: '2026-03-05' };
const PINNED: Line = { ...LINE };

const COLUMNS: readonly WjGridColumn<Line>[] = [
  { id: 'price', header: 'Price', field: 'price', type: 'number' },
  { id: 'name', header: 'Name', field: 'name', format: (value) => `<${value}>` },
  { id: 'day', header: 'Day', field: 'day', type: 'date' },
  { id: 'actions', header: 'Actions' },
  { id: 'select', header: 'Select', rowSelector: true },
];

interface Given {
  readonly columns?: readonly WjGridColumn<Line>[];
  readonly isRemote?: boolean;
  readonly change?: ChangeColumn;
  readonly set?: typeof WJ_GRID_EN;
}

function made(list: readonly WjGridCalculatedColumn[], given: Given = {}): readonly Column[] {
  const { columns = COLUMNS, isRemote = false, change = (column) => column } = given;
  const { locale, texts } = given.set ?? WJ_GRID_EN;
  return calculatedColumns(
    {
      appColumns: signal(columns as readonly Column[]),
      list: signal(list),
      isRemote: signal(isRemote),
      isPinnedRow: (row) => row === PINNED,
      intl: { locale: signal(locale), texts: signal(texts) },
    },
    { texts: WJ_GRID_CALCULATED_EN, change },
  );
}

function one(expression: string, given?: Given): Column {
  return made([{ id: 'c1', header: 'Total', expression }], given)[0];
}

describe('calculatedColumns (#886)', () => {
  it('makes a column of the kind of the expression, after the id and the header (D2, D5)', () => {
    const column = one('[price] * 2');
    expect(column).toMatchObject({ id: 'c1', header: 'Total', type: 'number' });
    expect(column.value!(LINE)).toBe(2469);
    expect(one('[day]').type).toBe('date');
    expect(one('[price] > 1').type).toBe('boolean');
  });

  it('reads a text as it is shown, and another column by its value (D5)', () => {
    expect(one('[name] & "!"').value!(LINE)).toBe('<Lamp>!');
    expect(one('[name] & [price]', { set: WJ_GRID_IT }).value!(LINE)).toBe('<Lamp>1234,5');
  });

  it('has room for its header, unless the app says another width (D10)', () => {
    expect(one('1').minWidth).toBe(8);
    const leastWith = (change: Partial<WjGridColumn<unknown>>) =>
      one('1', { change: (column) => ({ ...column, ...change }) }).minWidth;
    expect(leastWith({ minWidth: 5 })).toBe(5);
    expect(leastWith({ width: 6 })).toBe(6);
    expect(leastWith({ maxWidth: 7 })).toBe(7);
    expect(leastWith({ width: 12, maxWidth: 20 })).toBe(8);
  });

  it('calculates nothing for a pinned row (D2)', () => {
    expect(one('[price]').value!(PINNED)).toBeNull();
  });

  it('writes a year without groups (D5)', () => {
    const { format } = one('YEAR([day])');
    expect(format!(2026, LINE)).toBe('2026');
    expect(one('YEAR([day]) + 1').format).toBeUndefined();
  });

  it('knows today (D16)', () => {
    vi.useFakeTimers({ now: new Date(2026, 4, 6, 23, 30) });
    try {
      expect(one('TODAY()').value!(LINE)).toBe('2026-05-06');
    } finally {
      vi.useRealTimers();
    }
  });

  describe('the description of the header (D9)', () => {
    it('is the expression as people read it', () => {
      expect(one('ROUND([price] * 1.5, 1)').headerDescription).toBe('= ROUND([Price] * 1.5, 1)');
      expect(one('ROUND([price] * 1.5, 1)', { set: WJ_GRID_IT }).headerDescription).toBe(
        '= ROUND([Price] * 1,5; 1)',
      );
    });

    it('is cut at 200 characters', () => {
      const long = one(`"${'a'.repeat(300)}"`).headerDescription!;
      expect(long).toHaveLength(200);
      expect(long.endsWith('…')).toBe(true);
    });

    it('says why the column is blank', () => {
      const column = one('[cost] * 2');
      expect(column.headerDescription).toBe('Cannot be calculated: there is no column “cost”');
      expect(column.type).toBe('text');
      expect(column.value!(LINE)).toBeNull();
    });

    it('names the calculated column that is wrong', () => {
      const [, second] = made([
        { id: 'c1', header: 'Margin', expression: '[cost]' },
        { id: 'c2', header: 'Double', expression: '[c1] * 2' },
      ]);
      expect(second.headerDescription).toBe('Cannot be calculated: “Margin” cannot be calculated');
    });

    it.each(['actions', 'select'])('finds no column “%s”, which has no value', (id) => {
      expect(one(`[${id}]`).headerDescription).toContain('there is no column');
    });
  });

  describe('what it can do (D10)', () => {
    const able: Given = {
      columns: [
        { ...COLUMNS[0], sortable: true, hideable: true },
        { ...COLUMNS[1], groupable: true, filterable: true },
        COLUMNS[2],
      ],
    };

    it('is what at least one column of the app can', () => {
      expect(one('[price]', able)).toMatchObject({
        sortable: true,
        filterable: true,
        groupable: true,
        hideable: true,
      });
      expect(one('[price]', able).resizable).toBeUndefined();
    });

    it('leaves to the server what is of the server (D15)', () => {
      const entry = { id: 'c1', header: 'Total', expression: '[price]', aggregate: 'sum' } as const;
      const [column] = made([entry], { ...able, isRemote: true });
      expect(column.hideable).toBe(true);
      for (const key of ['sortable', 'filterable', 'groupable', 'aggregate'] as const) {
        expect(column[key]).toBeUndefined();
      }
      const [turnedOn] = made([entry], {
        isRemote: true,
        change: (given, { aggregate }) => ({ ...given, sortable: true, aggregate }),
      });
      expect(turnedOn).toMatchObject({ sortable: true, aggregate: 'sum' });
    });

    it('has the total of its entry, but not when it is wrong', () => {
      const entry = { id: 'c1', header: 'Total', aggregate: 'count' } as const;
      expect(made([{ ...entry, expression: '[price]' }])[0].aggregate).toBe('count');
      const change: ChangeColumn = (column) => ({ ...column, aggregate: 'count' });
      expect(made([{ ...entry, expression: '[cost]' }], { change })[0].aggregate).toBeUndefined();
    });
  });

  describe('what the app changes (D10)', () => {
    it('is all but what the grid needs', () => {
      const column = one('[price]', {
        change: (given, calculated) => ({
          ...given,
          id: 'other',
          type: 'text',
          value: () => 'x',
          field: 'price' as never,
          editable: true,
          parse: () => 1,
          rowNumber: true,
          header: calculated.header.toUpperCase(),
          width: 7,
          columnGroup: 'money',
          headerDescription: undefined,
        }),
      });
      expect(column).toMatchObject({
        id: 'c1',
        type: 'number',
        header: 'TOTAL',
        width: 7,
        columnGroup: 'money',
      });
      expect(column.value!(LINE)).toBe(1234.5);
      for (const key of ['field', 'editable', 'parse', 'rowNumber', 'headerDescription'] as const) {
        expect(column[key]).toBeUndefined();
      }
    });

    it('writes values, never a blank or what is wrong', () => {
      const change: ChangeColumn = (given) => ({
        ...given,
        format: (value) => `€ ${Number(value).toFixed(2)}`,
      });
      expect(one('[price]', { change }).format!(2, LINE)).toBe('€ 2.00');
      expect(one('[price]', { change }).format!(null, LINE)).toBe('');
      expect(one('[cost]', { change }).format).toBeUndefined();
    });
  });

  describe('a row with a wrong formula (#887, D13)', () => {
    const columns: readonly WjGridColumn<Line>[] = [
      { id: 'price', header: 'Price', field: 'price', type: 'number', formulas: true },
      { id: 'name', header: 'Name', field: 'name' },
    ];
    // Without the component that calculates them, all formulas are wrong (#887, D2).
    const wrong = { ...LINE, price: '=1 + 2' } as unknown as Line;
    const cellOf = (column: Column, row: Line) => {
      const { value, isWrong } = resolveColumn(column, 'en', WJ_GRID_EN.texts);
      return [value(row), isWrong(row), column.cellError?.(row) ?? null];
    };

    it('is a blank with the sign of an error, which names the column', () => {
      const column = one('[price] * 2', { columns });
      expect(cellOf(column, LINE)).toEqual([2469, false, null]);
      expect(cellOf(column, wrong)).toEqual([
        null,
        true,
        'Cannot be calculated: “Price” cannot be calculated',
      ]);
    });

    it('says it also through another calculated column', () => {
      const [, twice] = made(
        [
          { id: 'c1', header: 'Net', expression: '[price] * 2' },
          { id: 'c2', header: 'Gross', expression: '[c1] * 2' },
        ],
        { columns },
      );
      expect(cellOf(twice, wrong)).toEqual([
        null,
        true,
        'Cannot be calculated: “Net” cannot be calculated',
      ]);
    });

    it('comes before what the app says, and is not said of a pinned row', () => {
      const change: ChangeColumn = (column) => ({ ...column, cellError: () => 'Too low' });
      const column = one('[price] * 2', { columns, change });
      expect(cellOf(column, LINE)).toEqual([2469, false, 'Too low']);
      expect(cellOf(column, wrong)[2]).toContain('Price');
      expect(cellOf(column, PINNED)).toEqual([null, false, 'Too low']);
    });

    it('is not asked where no formula is named', () => {
      expect(one('[name] & "!"', { columns }).cellError).toBeUndefined();
    });
  });

  it('leaves out an id of the app (D2)', () => {
    const list = [
      { id: 'price', header: 'Mine', expression: '1' },
      { id: 'c1', header: 'Total', expression: '[price] * 2' },
    ];
    const columns = made(list);
    expect(columns.map(({ id }) => id)).toEqual(['c1']);
    expect(columns[0].value!(LINE)).toBe(2469);
    expect(repeatedIds(COLUMNS as readonly Column[], list)).toEqual(['price']);
  });
});
