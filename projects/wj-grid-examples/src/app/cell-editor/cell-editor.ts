import { Component, computed, signal, TemplateRef, viewChild } from '@angular/core';
import {
  WjGrid,
  WjGridCellsChange,
  WjGridColumn,
  WjGridEditorContext,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';
import { withValues } from '../data/with-values';

@Component({
  selector: 'example-cell-editor',
  imports: [WjGrid],
  templateUrl: './cell-editor.html',
  styleUrl: './cell-editor.scss',
})
export class CellEditor {
  protected readonly people = signal(PEOPLE);

  private readonly slider = viewChild.required<TemplateRef<WjGridEditorContext<Person>>>('slider');

  protected readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 9 },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      editable: true,
      editor: this.slider(),
      minWidth: 9,
    },
  ]);
  protected readonly personId = (person: Person): number => person.id;

  /** The grid says what to change. You write it. */
  protected write({ changes }: WjGridCellsChange<Person>): void {
    this.people.update((people) => withValues(people, changes));
  }
}
