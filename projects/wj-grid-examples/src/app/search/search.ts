import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridQuickFilter } from '@wojciechjablonski/grid-angular';

import { FULL_TIME_HOURS, PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-search',
  imports: [WjGrid, WjGridQuickFilter],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 8 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 7 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly onlyFullTime = signal(false);
  /** Runs again when a signal it reads changes. */
  protected readonly isWanted = (person: Person): boolean =>
    !this.onlyFullTime() || person.hours >= FULL_TIME_HOURS;
}
