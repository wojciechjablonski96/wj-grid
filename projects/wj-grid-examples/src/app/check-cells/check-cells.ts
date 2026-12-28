import { Component, signal } from '@angular/core';
import { WjGrid, WjGridCellsChange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { FULL_TIME_HOURS, PEOPLE, Person } from '../data/people';
import { withValues } from '../data/with-values';

@Component({
  selector: 'example-check-cells',
  imports: [WjGrid],
  templateUrl: './check-cells.html',
})
export class CheckCells {
  protected readonly people = signal(PEOPLE);
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 6 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      editable: true,
      minWidth: 6,
      // Never gets into the cell.
      validate: (hours) => (Number(hours) > 48 ? 'At most 48 hours' : null),
      // May stay in the cell, with a mark.
      cellError: ({ role, hours }) =>
        role === 'Operator' && hours < FULL_TIME_HOURS ? 'Too few for an operator' : null,
    },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Person>): void {
    this.people.update((people) => withValues(people, changes));
  }
}
