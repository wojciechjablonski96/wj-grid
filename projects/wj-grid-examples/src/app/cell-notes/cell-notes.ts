import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  WjGridNote,
  WjGridNoteChange,
  WjGridNotes,
} from '@wojciechjablonski/grid-angular';

import { PEOPLE, Person } from '../data/people';

@Component({
  selector: 'example-cell-notes',
  imports: [WjGrid, WjGridNotes],
  templateUrl: './cell-notes.html',
})
export class CellNotes {
  protected readonly people = PEOPLE;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 9 },
    { id: 'role', header: 'Role', field: 'role', sortable: true, minWidth: 7 },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', minWidth: 5 },
  ];
  protected readonly personId = (person: Person): number => person.id;

  protected readonly notes = signal<readonly WjGridNote[]>([
    { rowKey: 1, columnId: 'role', text: 'Leads both teams\nuntil June.', byline: 'Greta, 4 May' },
    { rowKey: 3, columnId: 'hours', text: 'Asked for 32 hours.', byline: 'Amara, 11 May' },
  ]);

  protected write({ rowKey, columnId, text }: WjGridNoteChange): void {
    this.notes.update((notes) => {
      const others = notes.filter((note) => note.rowKey !== rowKey || note.columnId !== columnId);
      return text === null ? others : [...others, { rowKey, columnId, text, byline: 'You, today' }];
    });
  }
}
