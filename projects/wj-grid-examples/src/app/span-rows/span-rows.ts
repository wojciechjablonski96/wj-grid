import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid-angular';

import { Shift, SHIFTS } from '../data/shifts';

@Component({
  selector: 'example-span-rows',
  imports: [WjGrid],
  templateUrl: './span-rows.html',
})
export class SpanRows {
  protected readonly shifts = SHIFTS;
  protected readonly columns: readonly WjGridColumn<Shift>[] = [
    { id: 'unit', header: 'Unit', field: 'unit', sortable: true, spanRows: true, minWidth: 6.5 },
    {
      id: 'role',
      header: 'Role',
      field: 'role',
      sortable: true,
      minWidth: 6.5,
      // A role ends with its unit.
      spanRows: (shift, above) => shift.role === above.role && shift.unit === above.unit,
    },
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 8 },
  ];
  protected readonly shiftId = (shift: Shift): number => shift.id;

  /** Brings the rows with the same value together. */
  protected readonly sort = signal<readonly WjGridSortKey[]>([
    { columnId: 'unit', direction: 'asc' },
    { columnId: 'role', direction: 'asc' },
  ]);
}
