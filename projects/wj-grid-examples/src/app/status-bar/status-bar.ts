import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridStatusBar } from '@wojciechjablonski/grid-angular';

import { Week, WEEKS } from '../data/weeks';

const DAY = { type: 'number', minWidth: 3.5 } as const;

@Component({
  selector: 'example-status-bar',
  imports: [WjGrid, WjGridStatusBar],
  templateUrl: './status-bar.html',
})
export class StatusBar {
  protected readonly weeks = WEEKS;
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 7.5 },
    { ...DAY, id: 'monday', header: 'Mon', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tue', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wed', field: 'wednesday' },
    { ...DAY, id: 'thursday', header: 'Thu', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Fri', field: 'friday' },
  ];
  protected readonly weekId = (week: Week): number => week.id;
  protected readonly selected = signal<readonly unknown[]>([]);
}
