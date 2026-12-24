import type { WjGridColumn } from '../model/wj-grid-column';
import { withSelectorColumns } from './selector-column';

interface Row {
  readonly name: string;
}

const NAME: WjGridColumn<Row> = { id: 'name', header: 'Name', field: 'name' };

describe('withSelectorColumns (#275, D6)', () => {
  it('gives back the same list without a selector column', () => {
    const columns = [NAME];
    expect(withSelectorColumns(columns, true)).toBe(columns);
  });

  it('keeps of a selector column only what it may have, 3 rem wide', () => {
    const pick: WjGridColumn<Row> = {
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
    expect(withSelectorColumns([pick, NAME], true)).toEqual([
      { id: 'pick', header: 'Select', rowSelector: true, pinned: 'start', width: 3 },
      NAME,
    ]);
    expect(withSelectorColumns([{ ...pick, width: 4 }], true)[0].width).toBe(4);
  });

  it('leaves it out when rows cannot be selected', () => {
    expect(
      withSelectorColumns([{ id: 'pick', header: 'Select', rowSelector: true }, NAME], false),
    ).toEqual([NAME]);
  });
});
