import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridFilters,
  WjGridSidePanel,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-side-panel',
  imports: [WjGrid, WjGridSidePanel],
  templateUrl: './side-panel.html',
  styleUrl: './side-panel.scss',
})
export class SidePanel {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', filterable: true, hideable: true, minWidth: 7 },
    {
      id: 'hired',
      header: 'Hired',
      field: 'hired',
      type: 'date',
      filterable: true,
      hideable: true,
      minWidth: 8,
    },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      filterable: true,
      hideable: true,
      minWidth: 6,
    },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly filters = signal<WjGridFilters>({});
}
