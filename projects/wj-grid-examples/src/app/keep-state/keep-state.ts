import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn, WjGridState } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

const PLACE = 'people-view';

/** What was saved; nothing when it cannot be read. */
function savedState(): WjGridState {
  try {
    return JSON.parse(localStorage.getItem(PLACE) ?? '{}');
  } catch {
    return {};
  }
}

@Component({
  selector: 'example-keep-state',
  imports: [WjGrid],
  templateUrl: './keep-state.html',
})
export class KeepState {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 7 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', sortable: true, minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true, minWidth: 7.5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly saved = savedState();
  protected readonly api = signal<WjGridApi<Person> | null>(null);

  protected save(state: WjGridState): void {
    localStorage.setItem(PLACE, JSON.stringify(state));
  }

  protected forget(): void {
    localStorage.removeItem(PLACE);
    this.api()?.setState({});
  }
}
