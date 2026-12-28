import { Component, computed, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

const STATES = ['Rows', 'Loading', 'Empty', 'Error'] as const;
type State = (typeof STATES)[number];

@Component({
  selector: 'example-grid-states',
  imports: [WjGrid],
  templateUrl: './grid-states.html',
  styleUrl: './grid-states.scss',
})
export class GridStates {
  protected readonly states = STATES;
  protected readonly state = signal<State>('Rows');
  protected readonly people = computed(() => (this.state() === 'Rows' ? PEOPLE : []));
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', minWidth: 7 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 6 },
  ];
  protected readonly personId = (person: Person): number => person.id;
}
