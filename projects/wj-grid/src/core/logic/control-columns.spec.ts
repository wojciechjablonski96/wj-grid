import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { isControlColumn, withControlColumns } from './control-columns';

interface Row {
  readonly name: string;
}

const NAME: WjGridColumnBase<Row> = { id: 'name', header: 'Name', field: 'name' };

describe('withControlColumns (#275, D6; #289, D4)', () => {
  it('gives back the same list without a selector column', () => {
    const columns = [NAME];
    expect(withControlColumns(columns, { canSelect: true, canMove: true })).toBe(columns);
  });

  it('keeps of a selector column only what it may have, 3 rem wide', () => {
    const pick: WjGridColumnBase<Row> = {
      id: 'pick',
      header: 'Select',
      rowSelector: true,
      pinned: 'start',
      sortable: true,
      filterable: true,
      resizable: true,
      field: 'name',
      minWidth: 8,
    };
    expect(withControlColumns([pick, NAME], { canSelect: true, canMove: false })).toEqual([
      { id: 'pick', header: 'Select', rowSelector: true, pinned: 'start', width: 3 },
      NAME,
    ]);
    expect(
      withControlColumns([{ ...pick, width: 4 }], { canSelect: true, canMove: false })[0].width,
    ).toBe(4);
  });

  it('leaves it out when rows cannot be selected', () => {
    expect(
      withControlColumns([{ id: 'pick', header: 'Select', rowSelector: true }, NAME], {
        canSelect: false,
        canMove: true,
      }),
    ).toEqual([NAME]);
  });

  it('does the same for a column of handles, by whether rows can move', () => {
    const handle: WjGridColumnBase<Row> = {
      id: 'handle',
      header: 'Move',
      rowHandle: true,
      sortable: true,
    };
    expect(withControlColumns([handle, NAME], { canSelect: false, canMove: true })).toEqual([
      { id: 'handle', header: 'Move', rowHandle: true, width: 3 },
      NAME,
    ]);
    expect(withControlColumns([handle, NAME], { canSelect: true, canMove: false })).toEqual([NAME]);
  });

  it('always keeps a column of numbers, without a width unless the app gives one (#883)', () => {
    const number: WjGridColumnBase<Row> = {
      id: 'number',
      header: 'Row number',
      rowNumber: true,
      pinned: 'start',
      sortable: true,
      filterable: true,
      groupable: true,
      field: 'name',
    };
    const controls = { canSelect: false, canMove: false };
    expect(withControlColumns([number, NAME], controls)).toEqual([
      { id: 'number', header: 'Row number', rowNumber: true, pinned: 'start' },
      NAME,
    ]);
    expect(withControlColumns([{ ...number, width: 6 }], controls)[0].width).toBe(6);
  });

  it('takes the first of several flags, also for whether the column is there (#883, D1)', () => {
    const all: WjGridColumnBase<Row> = {
      id: 'all',
      header: 'All',
      rowNumber: true,
      rowHandle: true,
      rowSelector: true,
    };
    expect(withControlColumns([all], { canSelect: true, canMove: true })).toEqual([
      { id: 'all', header: 'All', rowSelector: true, width: 3 },
    ]);
    expect(withControlColumns([all], { canSelect: false, canMove: true })).toEqual([]);
    const handle = { ...all, rowSelector: false };
    expect(withControlColumns([handle], { canSelect: true, canMove: true })).toEqual([
      { id: 'all', header: 'All', rowHandle: true, width: 3 },
    ]);
    expect(withControlColumns([handle], { canSelect: true, canMove: false })).toEqual([]);
  });

  it('knows the columns without data', () => {
    expect(isControlColumn(NAME)).toBe(false);
    expect(isControlColumn({ ...NAME, rowSelector: true })).toBe(true);
    expect(isControlColumn({ ...NAME, rowHandle: true })).toBe(true);
    expect(isControlColumn({ ...NAME, rowNumber: true })).toBe(true);
  });
});
