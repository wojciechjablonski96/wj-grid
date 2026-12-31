import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { fillChanges, isEditableAt, mayBeEditable } from './cell-fill';
import { formulaColumn } from './formula-column.testing';
import { resolveColumn } from './resolve-column';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';

interface Row {
  readonly id: number;
  readonly hours: number;
  readonly day?: Date;
}

const resolve = (column: WjGridColumnBase<Row>) => resolveColumn(column, 'en', WJ_GRID_EN.texts);
const HOURS = resolve({ id: 'hours', header: 'Hours', field: 'hours', editable: true });
const rows = (...hours: number[]): Row[] => hours.map((value, id) => ({ id, hours: value }));

describe('fillChanges (#276, D10)', () => {
  it('repeats the source rows in turn', () => {
    const targets = rows(9, 9, 9);
    const { changes } = fillChanges(rows(1, 2), targets, [HOURS]);
    expect(changes.map((change) => change.value)).toEqual([1, 2, 1]);
    expect(changes[2]).toEqual({ row: targets[2], columnId: 'hours', value: 1, previous: 9 });
  });

  it('leaves out what is the same already, a date of the same time too', () => {
    expect(fillChanges(rows(1), rows(1, 2), [HOURS]).changes).toHaveLength(1);
    const day = resolve({ id: 'day', header: 'Day', field: 'day', editable: true });
    const at = (time: number): Row => ({ id: 0, hours: 0, day: new Date(time) });
    expect(fillChanges([at(5)], [at(5), at(6)], [day]).changes).toHaveLength(1);
  });

  it('leaves out cells the user may not change', () => {
    const first = resolve({ ...HOURS.source, editable: (row) => row.id === 0 });
    const locked = resolve({ ...HOURS.source, id: 'locked', editable: false });
    const { changes } = fillChanges(rows(1), rows(2, 3), [first, locked]);
    expect(changes.map((change) => change.row.id)).toEqual([0]);
  });
});

describe('fillChanges with `validate` (#280)', () => {
  it('leaves out and counts what the app refuses, among new values only', () => {
    const validate = (hours: unknown, row: Row) => (row.id === 0 && hours === 1 ? 'No' : null);
    const column = resolve({ ...HOURS.source, validate });
    const { changes, refused } = fillChanges(rows(1), rows(2, 3), [column]);
    expect(changes.map((change) => change.row.id)).toEqual([1]);
    expect(refused).toBe(1);
    expect(fillChanges(rows(1), rows(1), [column])).toEqual({ changes: [], refused: 0 });
  });
});

describe('fillChanges with formulas (#887, D7)', () => {
  it('refuses a formula where none is calculated, and repeats the values', () => {
    const column = formulaColumn({ '=1+1': 2 });
    const targets = [{ value: 5 }, { value: 6 }];
    const { changes, refused } = fillChanges([{ value: '=1+1' }, { value: 3 }], targets, [column]);
    expect(changes.map(({ row, value }) => [row, value])).toEqual([[targets[1], 3]]);
    expect(refused).toBe(1);
  });
});

describe('editable columns (#276, D8)', () => {
  it('are those with a value and any editable but false', () => {
    expect(mayBeEditable(HOURS.source)).toBe(true);
    expect(mayBeEditable({ ...HOURS.source, editable: () => false })).toBe(true);
    expect(mayBeEditable({ ...HOURS.source, editable: false })).toBe(false);
    expect(mayBeEditable({ id: 'x', header: 'X', editable: true })).toBe(false);
  });

  it('ask the function for each row', () => {
    const column = { ...HOURS.source, editable: (row: Row) => row.hours > 1 };
    expect(rows(1, 2).map((row) => isEditableAt(column, row))).toEqual([false, true]);
  });
});
