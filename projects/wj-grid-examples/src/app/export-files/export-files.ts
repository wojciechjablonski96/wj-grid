import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  wjGridCsv,
  wjGridDownload,
  wjGridXlsx,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-export-files',
  imports: [WjGrid],
  templateUrl: './export-files.html',
})
export class ExportFiles {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', groupable: true, minWidth: 8.5 },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', minWidth: 8 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', aggregate: 'sum', minWidth: 6 },
  ];
  protected readonly personId = (person: Person): number => person.id;
  protected readonly groupBy = signal<readonly string[]>(['role']);
  protected readonly api = signal<WjGridApi<Person> | null>(null);
  protected readonly failure = signal('');

  protected async saveExcel(): Promise<void> {
    this.failure.set('');
    try {
      const table = this.api()!.getTable();
      wjGridDownload(await wjGridXlsx(table, { sheetName: 'People' }), 'people.xlsx');
    } catch {
      this.failure.set('The file could not be made.');
    }
  }

  protected saveCsv(): void {
    wjGridDownload(wjGridCsv(this.api()!.getTable()), 'people.csv');
  }
}
