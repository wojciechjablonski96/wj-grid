import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

const sumOfHours = (people: readonly Person[]): number =>
  people.reduce((sum, { hours }) => sum + hours, 0);

@Component({
  selector: 'example-pinned-rows',
  imports: [WjGrid],
  templateUrl: './pinned-rows.html',
  styleUrl: './pinned-rows.scss',
})
export class PinnedRows {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 8 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 6 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number' },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** A row as the others: the grid does not count it, you do. */
  protected readonly totals: readonly Person[] = [
    { id: 0, name: 'Total', role: '', hired: '', hours: sumOfHours(this.people) },
  ];
}
