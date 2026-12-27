import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid';

import { PEOPLE, Person } from '../data/people';

/** The hours of a week from which somebody works full time. */
const FULL_TIME_HOURS = 36;

@Component({
  selector: 'example-columns',
  imports: [WjGrid],
  templateUrl: './columns.html',
})
export class Columns {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    // Gone while the grid is narrower than 30 rem.
    { id: 'role', header: 'Role', field: 'role', hideBelow: 30 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 7 },
    // Text of its own: the value stays a number.
    {
      id: 'hours',
      header: 'Hours',
      headerDescription: 'Each week, by contract',
      field: 'hours',
      type: 'number',
      format: (hours) => `${hours} h`,
    },
    // No property of the row: the value is worked out.
    {
      id: 'fullTime',
      header: 'Full time',
      value: ({ hours }) => hours >= FULL_TIME_HOURS,
      type: 'boolean',
    },
  ];
  protected readonly personId = (person: Person): number => person.id;
}
