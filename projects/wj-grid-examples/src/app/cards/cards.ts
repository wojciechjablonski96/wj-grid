import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridCard,
  WjGridColumn,
  WjGridSortControl,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-cards',
  imports: [WjGrid, WjGridCard, WjGridSortControl],
  templateUrl: './cards.html',
  styleUrl: './cards.scss',
})
export class Cards {
  protected readonly people = PEOPLE;
  protected readonly hired: WjGridColumn<Person> = {
    id: 'hired',
    header: 'Hired',
    field: 'hired',
    type: 'date',
    sortable: true,
    minWidth: 8,
  };
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 8 },
    this.hired,
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true, minWidth: 7 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly isNarrow = signal(true);

  protected toggleWidth(): void {
    this.isNarrow.update((isNarrow) => !isNarrow);
  }
}
