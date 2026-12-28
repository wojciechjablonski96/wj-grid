import { Component, computed, TemplateRef, viewChild } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridColumnGroupLabelContext,
} from '@wojciechjablonski/grid-angular';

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
  styleUrl: './column-groups.scss',
})
export class ColumnGroups {
  protected readonly weeks = WEEKS;
  protected readonly total = WEEKS.reduce((sum, week) => sum + hoursOf(week), 0);

  private readonly hours = viewChild.required<TemplateRef<WjGridColumnGroupLabelContext>>('hours');

  protected readonly groups = computed<readonly WjGridColumnGroup[]>(() => [
    { id: 'person', header: 'Person' },
    {
      id: 'week',
      header: 'Hours',
      headerDescription: `${this.total} hours in all`,
      label: this.hours(),
      openByDefault: true,
    },
  ]);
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
