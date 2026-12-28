import { Component, ViewEncapsulation } from '@angular/core';
import { WjGrid, WjGridClass, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { FULL_TIME_HOURS, PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-cell-colors',
  imports: [WjGrid],
  templateUrl: './cell-colors.html',
  styleUrl: './cell-colors.scss',
  encapsulation: ViewEncapsulation.None,
})
export class CellColors {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 6 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly rowClass = (person: Person): WjGridClass =>
    person.role === 'Lead' ? 'lead' : null;

  protected readonly cellClass = (
    value: unknown,
    _person: Person,
    column: WjGridColumn<Person>,
  ): WjGridClass => (column.id === 'hours' && Number(value) < FULL_TIME_HOURS ? 'part-time' : null);
}
