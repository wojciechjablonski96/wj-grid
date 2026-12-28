import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridPin } from '@wojciechjablonski/grid-angular';

import { hoursOf, Week, WEEKS } from '../data/weeks';

const DAY = { type: 'number', sortable: true, width: 9 } satisfies Partial<WjGridColumn<Week>>;

@Component({
  selector: 'example-pin-columns',
  imports: [WjGrid],
  templateUrl: './pin-columns.html',
})
export class PinColumns {
  protected readonly weeks = WEEKS;
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      sortable: true,
      width: 10,
      pinned: 'start',
    },
    { id: 'role', header: 'Role', field: 'role', sortable: true, width: 8.5 },
    { ...DAY, id: 'monday', header: 'Monday', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tuesday', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wednesday', field: 'wednesday', width: 10 },
    { ...DAY, id: 'thursday', header: 'Thursday', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Friday', field: 'friday' },
    { ...DAY, id: 'total', header: 'Total', value: hoursOf, width: 8 },
  ];
  protected readonly weekId = (week: Week): number => week.id;

  /** By column. The grid writes here what the user pins; `none` is a column taken off its side. */
  protected readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
}
