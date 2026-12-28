import { Component, signal } from '@angular/core';
import { WjGrid, WjGridCellsChange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Week, WEEKS } from '../data/weeks';
import { withValues } from '../data/with-values';

const DAY = { type: 'number', minWidth: 3.5, editable: true } as const;

@Component({
  selector: 'example-copy-cells',
  imports: [WjGrid],
  templateUrl: './copy-cells.html',
})
export class CopyCells {
  protected readonly weeks = signal(WEEKS);
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 7.5 },
    { ...DAY, id: 'monday', header: 'Mon', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tue', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wed', field: 'wednesday' },
    { ...DAY, id: 'thursday', header: 'Thu', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Fri', field: 'friday' },
  ];
  protected readonly weekId = (week: Week): number => week.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Week>): void {
    this.weeks.update((weeks) => withValues(weeks, changes));
  }
}
