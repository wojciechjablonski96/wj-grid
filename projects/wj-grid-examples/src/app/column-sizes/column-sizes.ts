import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-column-sizes',
  imports: [WjGrid],
  templateUrl: './column-sizes.html',
  styleUrl: './column-sizes.scss',
})
export class ColumnSizes {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    // Two parts of the free space, where the next column takes one.
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      flex: 2,
      minWidth: 9,
      resizable: true,
    },
    { id: 'role', header: 'Role', field: 'role', minWidth: 7, maxWidth: 16, resizable: true },
    // Always this wide, until somebody resizes it.
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', width: 9, resizable: true },
    // Always this wide.
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', width: 5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  /** By column, in rem. The grid writes here what the user resizes. */
  protected readonly widths = signal<Readonly<Record<string, number>>>({});

  protected resetWidths(): void {
    this.widths.set({});
  }
}
