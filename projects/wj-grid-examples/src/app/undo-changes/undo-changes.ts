import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridCellsChange,
  WjGridColumn,
} from '@wojciechjablonski/grid-angular';

import { Week, WEEKS } from '../data/weeks';
import { withValues } from '../data/with-values';

const DAY = { type: 'number', minWidth: 3.5, editable: true } as const;

@Component({
  selector: 'example-undo-changes',
  imports: [WjGrid],
  templateUrl: './undo-changes.html',
})
export class UndoChanges {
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
  protected readonly api = signal<WjGridApi<Week> | null>(null);

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Week>): void {
    this.weeks.update((weeks) => withValues(weeks, changes));
  }
}
