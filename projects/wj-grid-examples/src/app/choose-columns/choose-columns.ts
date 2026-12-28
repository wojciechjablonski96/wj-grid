import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-choose-columns',
  imports: [WjGrid],
  templateUrl: './choose-columns.html',
  styleUrl: './choose-columns.scss',
})
export class ChooseColumns {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    // Not `hideable`: the name of a row is always there.
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', hideable: true, minWidth: 7 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', hideable: true, minWidth: 8 },
    // Hidden until somebody asks for it.
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      hideable: true,
      visible: false,
      minWidth: 7,
    },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** By column. The grid writes here what the user shows and hides. */
  protected readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  protected readonly gridApi = signal<WjGridApi<Person> | null>(null);
}
