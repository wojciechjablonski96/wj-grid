import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, wjGridDraft } from '@wojciechjablonski/grid-angular';

import { Week, WEEKS } from '../data/weeks';

const DAY = { type: 'number', minWidth: 3.5, editable: true } as const;

@Component({
  selector: 'example-save-changes',
  imports: [WjGrid],
  templateUrl: './save-changes.html',
})
export class SaveChanges {
  /** What the server has. */
  private readonly weeks = signal(WEEKS);
  protected readonly weekId = (week: Week): number => week.id;
  protected readonly draft = wjGridDraft({ rows: this.weeks, rowId: this.weekId });
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 7.5 },
    { ...DAY, id: 'monday', header: 'Mon', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tue', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wed', field: 'wednesday' },
    { ...DAY, id: 'thursday', header: 'Thu', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Fri', field: 'friday' },
  ];

  /** Send `draft.changes()` to your server first. Then the changes are gone by themselves. */
  protected save(): void {
    this.weeks.set(this.draft.rows());
  }
}
