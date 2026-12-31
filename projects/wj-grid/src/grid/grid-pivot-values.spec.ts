import type { WjGridColumn } from '@wojciechjablonski/grid-angular';
import { headerCell, headers, settle } from './testing/grid-dom';
import { SHIFTS, SHIFT_COLUMNS, type Shift, pivotTable, showPivot } from './testing/pivot-host';

/** The columns of the shifts, with `changes` in that of the hours. */
const withHours = (changes: Partial<WjGridColumn<Shift>>): readonly WjGridColumn<Shift>[] =>
  SHIFT_COLUMNS.map((column) => (column.id === 'hours' ? { ...column, ...changes } : column));

describe('WjGrid: the values of a pivot (#888)', () => {
  it('asks a total of the app for the rows of each cell, and for no blank one', async () => {
    const aggregate = vi.fn((_: readonly unknown[], rows: readonly Shift[]) => rows.length * 100);
    await showPivot((host) => host.columns.set(withHours({ aggregate })));

    expect(pivotTable()).toEqual([
      'A (3) | 200 | 100 | 300',
      'B (3) | 100 | 200 | 300',
      'C (1) | 100 | · | 100',
      'Total | 400 | 300 | 700',
    ]);
    expect(headers()).toContain('2025, Hours');
    expect(aggregate.mock.calls.every(([, rows]) => rows.length > 0)).toBe(true);
  });

  it('writes the smallest value as its row does', async () => {
    await showPivot((host) => {
      host.columns.set(withHours({ aggregate: 'min', format: (hours) => `${hours} h` }));
    });

    expect(pivotTable().at(-1)).toBe('Total | 2 h | 4 h | 2 h');
  });

  it('orders the groups by the smallest value of a column, blank last', async () => {
    await showPivot((host) => host.columns.set(withHours({ aggregate: 'min' })));
    headerCell('2026, Minimum of Hours').click();
    await settle();
    headerCell('2026, Minimum of Hours').click();
    await settle();

    expect(pivotTable().map((row) => row[0])).toEqual(['B', 'A', 'C', 'T']);
  });

  it('writes the total of the column with its own format, and a count as a number', async () => {
    await showPivot((host) => {
      host.columns.set(withHours({ aggregateFormat: (total) => `${total} hours` }));
      host.pivot.set({
        columns: [],
        values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'count' }],
      });
    });

    expect(pivotTable().at(-1)).toBe('Total | 27 hours | 6');
  });

  it('has a column for each month, named by its key', async () => {
    await showPivot((host) => {
      const month: WjGridColumn<Shift> = {
        id: 'month',
        header: 'Month',
        type: 'date',
        groupable: true,
        value: ({ year, id }) => new Date(year, 0, id),
        valueKey: (value) => `January ${(value as Date).getFullYear()}`,
      };
      host.columns.set([...SHIFT_COLUMNS, month]);
      host.pivot.set({ columns: ['month'], values: [{ columnId: 'hours' }] });
    });

    expect(headers()).toEqual([
      'Ward',
      'January 2025, Sum of Hours',
      'January 2026, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    expect(pivotTable().at(-1)).toBe('Total | 17 | 10 | 27');
  });

  it('adds up a calculated column', async () => {
    await showPivot((host) => {
      host.calculated.set([
        { id: 'double', header: 'Double', expression: '[hours] * 2', aggregate: 'sum' },
      ]);
      host.pivot.set({ columns: ['year'], values: [{ columnId: 'double' }] });
    });

    expect(headers()).toContain('2025, Sum of Double');
    expect(pivotTable().at(-1)).toBe('Total | 34 | 20 | 54');
  });

  it('has no total where a formula is wrong', async () => {
    await showPivot((host) => {
      host.columns.set(withHours({ formulas: true }));
      host.hasFormulas.set(true);
      // 3 hours are written as a formula, and 7 as one that is wrong.
      const written: Readonly<Record<number, string>> = { 2: '=1 + 2', 7: '=1 +' };
      host.rows.set(
        SHIFTS.map((shift) => ({ ...shift, hours: (written[shift.id] ?? shift.hours) as never })),
      );
    });

    expect(pivotTable()).toEqual([
      'A (3) | 8 | 4 | 12',
      'B (3) | 2 | 6 | 8',
      'C (1) | · | · | ·',
      'Total | · | 10 | ·',
    ]);
  });

  it('leaves out a field and a value whose column is gone, and keeps the model', async () => {
    const { host } = await showPivot((host) =>
      host.pivot.set({ columns: ['gone', 'year'], values: [{ columnId: 'gone' }] }),
    );

    expect(pivotTable().at(-1)).toBe('Total | 4 | 3 | 7');
    expect(host.pivot()?.columns).toEqual(['gone', 'year']);
  });

  it('counts a column that is hidden, and searches as before', async () => {
    const { host } = await showPivot((host) => {
      host.columns.set(withHours({ hideable: true, visible: false }));
      host.quickFilter.set('nurse');
    });
    expect(pivotTable().at(-1)).toBe('Total | 17 | 17');

    host.rows.set(SHIFTS.slice(0, 2));
    await settle();
    expect(pivotTable().at(-1)).toBe('Total | 5 | 5');
  });
});
