import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-move-columns',
  imports: [WjGrid],
  templateUrl: './move-columns.html',
  styleUrl: './move-columns.scss',
})
export class MoveColumns {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 10 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 8 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', sortable: true, minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true, minWidth: 8 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The ids of the columns. The grid writes here what the user moves; empty is the order above. */
  protected readonly order = signal<readonly string[]>([]);

  protected resetOrder(): void {
    this.order.set([]);
  }
}
