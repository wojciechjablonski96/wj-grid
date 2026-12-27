import { Component } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridColumnGroup } from '@wojciechjablonski/grid';

import { hoursOf, Week, WEEKS } from '../data/weeks';

const HOURS = {
  type: 'number',
  minWidth: 6,
  columnGroup: 'week',
} satisfies Partial<WjGridColumn<Week>>;

/** Only while the group is open. */
const DAY = { ...HOURS, showWhen: 'open' } satisfies Partial<WjGridColumn<Week>>;

@Component({
  selector: 'example-column-groups',
  imports: [WjGrid],
  templateUrl: './column-groups.html',
})
export class ColumnGroups {
  protected readonly weeks = WEEKS;
  protected readonly groups: readonly WjGridColumnGroup[] = [
    { id: 'person', header: 'Person' },
    { id: 'week', header: 'Hours', initiallyOpen: true },
  ];
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      minWidth: 9,
      columnGroup: 'person',
    },
    { id: 'role', header: 'Role', field: 'role', minWidth: 6, columnGroup: 'person' },
    { ...DAY, id: 'monday', header: 'Mon', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tue', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wed', field: 'wednesday' },
    { ...DAY, id: 'thursday', header: 'Thu', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Fri', field: 'friday' },
    // Always there, so the closed group still says something.
    { ...HOURS, id: 'total', header: 'Total', value: hoursOf },
  ];
  protected readonly weekId = (week: Week): number => week.id;
}
