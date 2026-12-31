import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { type PivotListName, freeValue, pivotLists } from './pivot-fields';
import { COLUMNS, type PivotPortStub, pivotPort } from './pivot-port.testing';

/** A second column that can be a value: its total is of the app. */
const MIDDLE = {
  id: 'middle',
  header: 'Middle',
  field: 'hours',
  type: 'number',
  aggregate: () => 2,
} as const;

function setUp(pivot: Partial<WjGridPivot> = {}, rowFields: readonly string[] = []) {
  const stub = pivotPort({ columns: [], values: [], ...pivot });
  stub.rowFields.set(rowFields);
  return stub;
}

function listOf({ port }: PivotPortStub, name: PivotListName) {
  return pivotLists(port, WJ_GRID_PIVOT_EN).find((list) => list.name === name)!;
}

const fields = (stub: PivotPortStub, name: PivotListName): readonly string[] =>
  listOf(stub, name).fields.map((field) => field.name);
const offers = (stub: PivotPortStub, name: PivotListName): readonly string[] =>
  listOf(stub, name).offers.map(({ id }) => id);

/** The totals of the first value: `*` the chosen one, `-` those of another value. */
function totals(stub: PivotPortStub, index = 0): readonly string[] {
  return listOf(stub, 'values').fields[index].totals.map(
    ({ label, isChosen, isTaken }) => `${isChosen ? '*' : ''}${isTaken ? '-' : ''}${label}`,
  );
}

describe('pivotLists (#888, D17)', () => {
  it('has the fields of each list in their order', () => {
    const stub = setUp({ columns: ['day'], values: [{ columnId: 'hours' }] }, ['role', 'ward']);

    expect(fields(stub, 'rows')).toEqual(['Role', 'Ward']);
    expect(fields(stub, 'columns')).toEqual(['Month']);
    expect(fields(stub, 'values')).toEqual(['Sum of Hours']);
  });

  it('offers to the rows and the columns what is in neither', () => {
    const stub = setUp({ columns: ['day'] }, ['ward']);

    expect(offers(stub, 'rows')).toEqual(['role']);
    expect(offers(stub, 'columns')).toEqual(['role']);
  });

  it('has in the rows alone a field that is in both', () => {
    const stub = setUp({ columns: ['ward', 'day'] }, ['ward']);

    expect(fields(stub, 'rows')).toEqual(['Ward']);
    expect(fields(stub, 'columns')).toEqual(['Month']);
  });

  it('leaves out what has no effect', () => {
    const stub = setUp({ columns: ['gone', 'hours'], values: [{ columnId: 'ward' }] }, ['gone']);

    expect([...fields(stub, 'rows'), ...fields(stub, 'columns')]).toEqual([]);
    expect(fields(stub, 'values')).toEqual([]);
  });

  it('offers a value while the column has a total that is not chosen', () => {
    const names = ['sum', 'average', 'min', 'max', 'count'] as const;
    const values = names.map((aggregate) => ({ columnId: 'hours', aggregate }));

    expect(offers(setUp({ values: values.slice(1) }), 'values')).toEqual(['hours']);
    expect(offers(setUp({ values }), 'values')).toEqual([]);
  });

  it('has the totals that suit a value, and says which another one has', () => {
    const stub = setUp({
      values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'max' }],
    });

    expect(totals(stub)).toEqual(['*Sum', 'Average', 'Minimum', '-Maximum', 'Count']);
    expect(totals(stub, 1)).toEqual(['-Sum', 'Average', 'Minimum', '*Maximum', 'Count']);
  });

  it('has the total that the app calculates, and one that it gave though it does not suit', () => {
    const stub = setUp({ values: [{ columnId: 'middle' }] });
    stub.columns.set([...COLUMNS, MIDDLE]);
    expect(totals(stub)).toEqual(['*Custom', 'Sum', 'Average', 'Minimum', 'Maximum', 'Count']);

    stub.columns.set([{ ...MIDDLE, type: 'text', aggregate: 'count' }]);
    stub.pivot.set({ columns: [], values: [{ columnId: 'middle', aggregate: 'max' }] });
    expect(totals(stub)).toEqual(['*Maximum', 'Count']);
  });

  it('knows a value by its total, and its controls by their place', () => {
    const stub = setUp({ values: [{ columnId: 'hours' }] });
    const [before] = listOf(stub, 'values').fields;
    stub.pivot.set({ columns: [], values: [{ columnId: 'hours', aggregate: 'max' }] });
    const [after] = listOf(stub, 'values').fields;

    expect(after.key).not.toBe(before.key);
    expect(after.track).toBe(before.track);
  });
});

describe('freeValue', () => {
  it('has the total of the column first, then those not chosen yet', () => {
    const stub = setUp();
    expect(freeValue(stub.port, 'hours')).toEqual({ columnId: 'hours' });

    stub.pivot.set({ columns: [], values: [{ columnId: 'hours', aggregate: 'sum' }] });
    expect(freeValue(stub.port, 'hours')).toEqual({ columnId: 'hours', aggregate: 'average' });
  });

  it('is nothing for a column that has no total', () => {
    expect(freeValue(setUp().port, 'ward')).toBeNull();
    expect(freeValue(setUp().port, 'gone')).toBeNull();
  });
});
