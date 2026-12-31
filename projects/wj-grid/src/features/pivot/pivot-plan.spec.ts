import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { pivotPlan } from './pivot-plan';
import { COLUMNS, type PivotPortStub, pivotPort } from './pivot-port.testing';

describe('pivotPlan', () => {
  const planOf = ({ port }: PivotPortStub) => pivotPlan(port, WJ_GRID_PIVOT_EN);
  const namesOf = (pivot: Partial<WjGridPivot>): readonly string[] =>
    planOf(pivotPort({ columns: [], values: [], ...pivot })).values.map(({ name }) => name);

  it('takes the fields that may group the rows, in their order', () => {
    const stub = pivotPort({ columns: ['role', 'hours', 'gone', 'ward'], values: [] });

    expect(planOf(stub).columnFields.map(({ id }) => id)).toEqual(['role', 'ward']);
  });

  it('leaves out a field that the rows are grouped by', () => {
    const stub = pivotPort({ columns: ['role', 'ward'], values: [] });
    stub.rowFields.set(['ward']);

    expect(planOf(stub).columnFields.map(({ id }) => id)).toEqual(['role']);
  });

  it('names a value with its total, that of the column when it says none', () => {
    expect(namesOf({ values: [{ columnId: 'hours' }] })).toEqual(['Sum of Hours']);
    expect(namesOf({ values: [{ columnId: 'hours', aggregate: 'max' }] })).toEqual([
      'Maximum of Hours',
    ]);
  });

  it('names a value of a total of the app with the column alone', () => {
    const stub = pivotPort({ columns: [], values: [{ columnId: 'hours' }] });
    stub.columns.set(COLUMNS.map((column) => ({ ...column, aggregate: () => 1 })));

    expect(planOf(stub).values[0].name).toBe('Hours');
  });

  it('takes a total of a column once, however it is said', () => {
    const values = [
      { columnId: 'hours' },
      { columnId: 'hours', aggregate: 'sum' as const },
      { columnId: 'hours', aggregate: 'min' as const },
    ];

    expect(namesOf({ values })).toEqual(['Sum of Hours', 'Minimum of Hours']);
  });

  it('leaves out a column without a total, and one that is gone', () => {
    const values = [{ columnId: 'ward', aggregate: 'count' as const }, { columnId: 'gone' }];

    expect(namesOf({ values })).toEqual(['Rows']);
  });

  it('counts the rows, blank or not, when nothing is chosen', () => {
    const [{ column, columnId }] = planOf(pivotPort({ columns: [], values: [] })).values;
    const { aggregate, type } = column.source;

    expect(columnId).toBeNull();
    expect(type).toBe('number');
    expect(typeof aggregate === 'function' && aggregate([], [1, 2, 3])).toBe(3);
  });

  describe('the format of a total', () => {
    const formatOf = (aggregate: 'min' | 'count' | undefined, own: 'sum' | (() => number)) => {
      const stub = pivotPort({ columns: [], values: [{ columnId: 'hours', aggregate }] });
      const aggregateFormat = (): string => '7 h';
      stub.columns.set([{ id: 'hours', header: 'Hours', aggregate: own, aggregateFormat }]);
      return planOf(stub).values[0].column.source.aggregateFormat?.(7);
    };

    it('is kept for the total of the column, and for another amount', () => {
      expect(formatOf(undefined, 'sum')).toBe('7 h');
      expect(formatOf('min', 'sum')).toBe('7 h');
    });

    it('is not used for a count, nor for another total than that of the app', () => {
      expect(formatOf('count', 'sum')).toBeUndefined();
      expect(formatOf('min', () => 7)).toBeUndefined();
    });
  });
});
