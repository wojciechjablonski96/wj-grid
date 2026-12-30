import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { FULL_TIME_HOURS, PEOPLE, Person } from '../data/people';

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
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', hideable: true, minWidth: 6 },
    {
      id: 'fullTime',
      header: 'Full time',
      value: ({ hours }) => hours >= FULL_TIME_HOURS,
      type: 'boolean',
      hideable: true,
      minWidth: 7,
    },
    // Hidden until somebody asks for them.
    {
      id: 'year',
      header: 'Year hired',
      value: ({ hired }) => hired.slice(0, 4),
      hideable: true,
      visible: false,
      minWidth: 7,
    },
    {
      id: 'number',
      header: 'Number',
      field: 'id',
      type: 'number',
      hideable: true,
      visible: false,
      minWidth: 6,
    },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** The ids of the columns, as the user puts them; empty is the order above. */
  protected readonly order = signal<readonly string[]>([]);
  /** By column. The grid writes here what the user shows and hides. */
  protected readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  protected readonly gridApi = signal<WjGridApi<Person> | null>(null);
}
