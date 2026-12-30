import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridCellMenu,
  WjGridColumn,
  WjGridHeaderMenu,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-cell-menu',
  imports: [WjGrid],
  templateUrl: './cell-menu.html',
})
export class CellMenu {
  protected readonly people = signal(PEOPLE);
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 7 },
  ];
  protected readonly personId = (person: Person): number => person.id;
  protected readonly done = signal('nothing yet');

  protected readonly cellMenu: WjGridCellMenu<Person> = ({ row }) => [
    {
      label: 'Greet',
      icon: 'icons/greet.svg',
      run: () => this.done.set(`greeted ${row.name}`),
    },
    {
      label: 'Remove',
      icon: 'icons/remove.svg',
      startsGroup: true,
      disabled: row.role === 'Lead',
      hint: row.role === 'Lead' ? 'A lead stays' : undefined,
      run: () => this.remove(row),
    },
  ];

  protected readonly headerMenu: WjGridHeaderMenu = (columnId) =>
    columnId === 'role'
      ? [
          {
            label: 'What the roles mean',
            icon: 'icons/info.svg',
            run: () => this.done.set('explained the roles'),
          },
        ]
      : [];

  private remove({ id, name }: Person): void {
    this.people.update((people) => people.filter((person) => person.id !== id));
    this.done.set(`removed ${name}`);
  }
}
