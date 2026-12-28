import { Component, signal } from '@angular/core';
import { WjGrid, WjGridCellsChange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';
import { withValues } from '../data/with-values';

const ROLES = ['Lead', 'Operator', 'Trainee'].map((role) => ({ value: role, label: role }));

@Component({
  selector: 'example-edit-cells',
  imports: [WjGrid],
  templateUrl: './edit-cells.html',
})
export class EditCells {
  protected readonly people = signal(PEOPLE);
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true, minWidth: 9 },
    {
      id: 'role',
      header: 'Role',
      field: 'role',
      editable: true,
      editor: { options: ROLES },
      minWidth: 7,
    },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', editable: true, minWidth: 9 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', editable: true, minWidth: 5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Person>): void {
    this.people.update((people) => withValues(people, changes));
  }
}
