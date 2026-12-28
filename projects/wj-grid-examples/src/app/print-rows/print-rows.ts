import { Component, signal } from '@angular/core';
import { WjGrid, WjGridApi, WjGridColumn, wjGridPrint } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-print-rows',
  imports: [WjGrid],
  templateUrl: './print-rows.html',
})
export class PrintRows {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', groupable: true, minWidth: 8.5 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum', minWidth: 6 },
  ];
  protected readonly personId = (person: Person): number => person.id;
  protected readonly groupBy = signal<readonly string[]>(['role']);
  protected readonly api = signal<WjGridApi<Person> | null>(null);
  protected readonly failure = signal('');

  protected async print(): Promise<void> {
    this.failure.set('');
    try {
      await wjGridPrint(this.api()!.getTable(), { title: 'People by role' });
    } catch {
      this.failure.set('This browser cannot print it.');
    }
  }
}
