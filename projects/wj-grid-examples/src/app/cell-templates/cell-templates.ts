import { Component, computed, signal, TemplateRef, viewChild } from '@angular/core';
import { WjGrid, WjGridCellContext, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-cell-templates',
  imports: [WjGrid],
  templateUrl: './cell-templates.html',
  styleUrl: './cell-templates.scss',
})
export class CellTemplates {
  protected readonly people = PEOPLE;
  protected readonly greeted = signal('nobody yet');

  private readonly role = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('role');
  private readonly actions = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('actions');

  protected readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', cell: this.role(), minWidth: 7 },
    { id: 'actions', header: 'Actions', cell: this.actions(), width: 6 },
  ]);
  protected readonly personId = (person: Person): number => person.id;
}
