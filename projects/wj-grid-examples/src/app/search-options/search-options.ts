import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridCellsChange,
  WjGridColumn,
  WjGridEditorOptionsLoad,
} from '@wojciechjablonski/grid-angular';

import { Customer, CustomerServer } from '../data/customer-server';
import { COUNTRIES, Visit, VISITS } from '../data/visits';
import { withValues } from '../data/with-values';

const COUNTRY_OPTIONS = COUNTRIES.map((country) => ({ value: country, label: country }));

@Component({
  selector: 'example-search-options',
  imports: [WjGrid],
  templateUrl: './search-options.html',
})
export class SearchOptions {
  private readonly server = new CustomerServer();
  /** The cells have ids. These are the names to show, of the rows and of every option found. */
  private readonly names = new Map<unknown, string>();

  private readonly findCustomers: WjGridEditorOptionsLoad = async ({ search }, abortSignal) => {
    const customers = await this.server.find(search, abortSignal);
    this.noteNames(customers);
    return customers.map(({ id, name }) => ({ value: id, label: name }));
  };

  protected readonly visits = signal(VISITS);
  protected readonly columns: readonly WjGridColumn<Visit>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    {
      id: 'country',
      header: 'Country',
      field: 'country',
      editable: true,
      editor: { options: COUNTRY_OPTIONS, searchable: true },
      minWidth: 8,
    },
    {
      id: 'customerId',
      header: 'Customer',
      field: 'customerId',
      format: (id) => this.names.get(id) ?? '',
      editable: true,
      editor: { options: this.findCustomers },
      minWidth: 9,
    },
  ];
  protected readonly visitId = (visit: Visit): number => visit.id;

  constructor() {
    this.noteNames(this.server.withIds(VISITS.map(({ customerId }) => customerId)));
  }

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Visit>): void {
    this.visits.update((visits) => withValues(visits, changes));
  }

  private noteNames(customers: readonly Customer[]): void {
    customers.forEach(({ id, name }) => this.names.set(id, name));
  }
}
