import { signal } from '@angular/core';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { PivotColumns } from './pivot-columns';
import { pivotPort } from './pivot-port.testing';

describe('the parts of a total of a pivot (#891, D5)', () => {
  let pivot: PivotColumns;

  const HOURS = { columnId: 'hours' };

  function setUp(model: WjGridPivot): void {
    pivot = new PivotColumns(pivotPort(model).port, signal(WJ_GRID_PIVOT_EN), signal(200));
  }

  const headers = (): readonly string[] => pivot.columns().map(({ header }) => header);
  const idOf = (header: string): string =>
    pivot.columns().find((column) => column.header === header)!.id;

  /** The headers of the columns that a total is of. */
  const partsOf = (header: string): readonly string[] => {
    const parts = pivot.partsOf(idOf(header));
    return pivot
      .columns()
      .filter(({ id }) => parts.has(id))
      .map((column) => column.header);
  };

  it('are the columns inside it, and other totals', () => {
    setUp({ columns: ['role', 'day'], values: [HOURS] });

    const [nurse] = headers().filter((header) => /^Nurse, .*Total/.test(header));
    const ofNurse = partsOf(nurse);
    expect(ofNurse).toHaveLength(2);
    expect(ofNurse.every((header) => header.startsWith('Nurse, '))).toBe(true);
    expect(ofNurse).not.toContain(nurse);

    const all = partsOf('Total, Sum of Hours');
    expect(all).toContain(nurse);
    // All of them, without the labels and itself.
    expect(all).toHaveLength(headers().length - 2);
  });

  it('are of the same value only', () => {
    setUp({ columns: ['role'], values: [HOURS, { columnId: 'hours', aggregate: 'max' }] });

    const parts = partsOf('Total, Maximum of Hours');
    expect(parts).toHaveLength(3);
    expect(parts.every((header) => header.endsWith('Maximum of Hours'))).toBe(true);
  });

  it('are none for a value, the labels and a column that is not there', () => {
    setUp({ columns: ['role'], values: [HOURS] });

    expect(partsOf('Nurse, Sum of Hours')).toEqual([]);
    expect(pivot.partsOf('pivot:rows').size).toBe(0);
    expect(pivot.partsOf('other').size).toBe(0);
  });
});
